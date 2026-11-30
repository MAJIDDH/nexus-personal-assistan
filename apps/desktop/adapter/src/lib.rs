use hmac::{Hmac, Mac};
use serde::Serialize;
use sha2::Sha256;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Clone)]
pub struct FixtureConfig {
    base: reqwest::Url,
    token: String,
}
impl FixtureConfig {
    pub fn new(base: &str, token: &str) -> Result<Self, &'static str> {
        let url = reqwest::Url::parse(base).map_err(|_| "invalid fixture")?;
        if url.scheme() != "http"
            || url.host_str() != Some("127.0.0.1")
            || url.port().unwrap_or(0) < 20000
            || url.path() != "/"
            || url.query().is_some()
            || url.fragment().is_some()
            || !url.username().is_empty()
            || url.password().is_some()
            || token.len() != 64
            || !token.bytes().all(|c| c.is_ascii_hexdigit())
        {
            return Err("invalid fixture");
        }
        Ok(Self {
            base: url,
            token: token.into(),
        })
    }
    pub fn from_env() -> Option<Self> {
        if std::env::var("NEXUS_DESKTOP_FIXTURE").ok().as_deref() != Some("1") {
            return None;
        }
        Self::new(
            &std::env::var("NEXUS_DESKTOP_FIXTURE_URL").ok()?,
            &std::env::var("NEXUS_DESKTOP_FIXTURE_TOKEN").ok()?,
        )
        .ok()
    }
}
fn mac(nonce: &str, token: &str) -> Hmac<Sha256> {
    let mut value =
        Hmac::<Sha256>::new_from_slice(token.as_bytes()).expect("HMAC accepts key length");
    value.update(b"nexus-desktop-fixture-v1:");
    value.update(nonce.as_bytes());
    value
}
#[cfg(test)]
fn sign_proof(nonce: &str, token: &str) -> String {
    mac(nonce, token)
        .finalize()
        .into_bytes()
        .iter()
        .map(|v| format!("{v:02x}"))
        .collect()
}
fn verify_proof(nonce: &str, token: &str, proof: &str) -> bool {
    if proof.len() != 64 {
        return false;
    }
    let bytes: Option<Vec<u8>> = proof
        .as_bytes()
        .chunks_exact(2)
        .map(|p| {
            std::str::from_utf8(p)
                .ok()
                .and_then(|s| u8::from_str_radix(s, 16).ok())
        })
        .collect();
    bytes
        .map(|v| mac(nonce, token).verify_slice(&v).is_ok())
        .unwrap_or(false)
}
#[derive(Serialize)]
pub struct BackendStatus {
    pub connected: bool,
    pub task_count: usize,
    pub message: &'static str,
}
impl BackendStatus {
    fn offline(message: &'static str) -> Self {
        Self {
            connected: false,
            task_count: 0,
            message,
        }
    }
}
async fn bounded_json(response: reqwest::Response) -> Result<serde_json::Value, ()> {
    if !response.status().is_success() {
        return Err(());
    }
    let mut response = response;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| ())? {
        if bytes.len() + chunk.len() > 65536 {
            return Err(());
        }
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| ())
}
pub(crate) async fn fixture_request(
    config: &FixtureConfig,
    path: &str,
    body: Option<serde_json::Value>,
    seconds: u64,
) -> Result<serde_json::Value, &'static str> {
    tokio::time::timeout(Duration::from_secs(seconds), async {
        let client = reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_millis(500))
            .build()
            .map_err(|_| ())?;
        static SEQUENCE: AtomicU64 = AtomicU64::new(0);
        let nonce = format!(
            "{}-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_err(|_| ())?
                .as_nanos(),
            SEQUENCE.fetch_add(1, Ordering::Relaxed)
        );
        let mut identity = config
            .base
            .join("__desktop_fixture/identity")
            .map_err(|_| ())?;
        identity.query_pairs_mut().append_pair("nonce", &nonce);
        let proof = bounded_json(client.get(identity).send().await.map_err(|_| ())?).await?;
        if !verify_proof(&nonce, &config.token, proof["proof"].as_str().ok_or(())?) {
            return Err(());
        }
        let health = bounded_json(
            client
                .get(config.base.join("api/health/ready").map_err(|_| ())?)
                .send()
                .await
                .map_err(|_| ())?,
        )
        .await?;
        if health["status"].as_str() != Some("ready")
            || health["service"].as_str() != Some("nexus-api")
            || health["dependencies"]["database"].as_str() != Some("ok")
        {
            return Err(());
        }
        let url = config.base.join(path).map_err(|_| ())?;
        let request = if let Some(body) = body {
            client.post(url).json(&body)
        } else {
            client.get(url)
        };
        bounded_json(
            request
                .bearer_auth(&config.token)
                .send()
                .await
                .map_err(|_| ())?,
        )
        .await
    })
    .await
    .map_err(|_| "timeout")?
    .map_err(|_| "unavailable")
}
pub async fn check_backend(config: Option<&FixtureConfig>) -> BackendStatus {
    let Some(config) = config else {
        return BackendStatus::offline("محیط آزمایشی ایزوله متصل نشده است.");
    };
    match fixture_request(config, "api/tasks", None, 3).await {
        Ok(value) if value.as_array().is_some_and(|v| v.len() <= 200) => BackendStatus {
            connected: true,
            task_count: value.as_array().unwrap().len(),
            message: "اتصال فقط‌خواندنی به NEXUS آزمایشی برقرار است.",
        },
        _ => BackendStatus::offline(
            "ارتباط آزمایشی قطع است یا اعتبار محیط تأیید نشد؛ هیچ عملیاتی اجرا نشد.",
        ),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    const TOKEN: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    #[test]
    fn permits_only_owned_loopback_fixture_ports() {
        assert!(FixtureConfig::new("http://127.0.0.1:49171", TOKEN).is_ok());
        for url in [
            "https://example.com",
            "http://localhost:49171",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5678",
            "http://127.0.0.1:49171/api",
            "http://127.0.0.1:49171?x=1",
            "http://user@127.0.0.1:49171",
            "http://127.0.0.1:49171/#x",
        ] {
            assert!(FixtureConfig::new(url, TOKEN).is_err(), "{url}");
        }
    }
    #[test]
    fn refuses_missing_or_invalid_fixture_key() {
        for token in ["", "short", &"g".repeat(64)] {
            assert!(FixtureConfig::new("http://127.0.0.1:49171", token).is_err());
        }
    }
    #[test]
    fn cryptographic_pairing_binds_exact_nonce_and_key() {
        let proof = sign_proof("nonce-one", TOKEN);
        assert!(verify_proof("nonce-one", TOKEN, &proof));
        assert!(!verify_proof("nonce-two", TOKEN, &proof));
        assert!(!verify_proof("nonce-one", &"b".repeat(64), &proof));
        assert!(!verify_proof("nonce-one", TOKEN, "not a proof"));
    }
}
pub mod hud;
