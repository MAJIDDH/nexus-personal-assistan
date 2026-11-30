use super::{fixture_request, FixtureConfig};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Mutex;
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub enum HudOperation {
    #[serde(rename = "task.list")]
    TaskList,
    #[serde(rename = "planner.today")]
    PlannerToday,
    #[serde(rename = "chat.send")]
    ChatSend,
}
#[derive(Clone, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct HudRequest {
    pub version: u8,
    pub request_id: String,
    pub session_id: String,
    pub operation: HudOperation,
    pub text: Option<String>,
}
impl HudRequest {
    pub fn validate(&self) -> Result<(), &'static str> {
        if self.version != 1
            || self.request_id.is_empty()
            || self.request_id.len() > 80
            || !self
                .request_id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'-')
        {
            return Err("invalid_request");
        }
        match self.operation {
            HudOperation::ChatSend => {
                if self
                    .text
                    .as_ref()
                    .is_none_or(|s| s.trim().is_empty() || s.encode_utf16().count() > 2000)
                {
                    return Err("invalid_text");
                }
            }
            _ => {
                if self.text.is_some() {
                    return Err("invalid_request");
                }
            }
        }
        Ok(())
    }
}
#[derive(Clone, Serialize)]
pub struct HudSession {
    pub version: u8,
    pub session_id: String,
    pub jarvis_licensed: bool,
    pub audio_available: bool,
    pub writes_available: bool,
}
#[derive(Clone, Serialize)]
pub struct HudResponse {
    pub version: u8,
    pub request_id: String,
    pub session_id: String,
    pub sequence: u64,
    pub outcome: String,
    pub data: Option<Value>,
}
struct State {
    backend_session: String,
    new_topic: bool,
    session: String,
    sequence: u64,
    busy: bool,
    cache: Vec<(HudRequest, HudResponse)>,
    cancel: tokio::sync::watch::Sender<bool>,
}
pub struct HudHost {
    config: Option<FixtureConfig>,
    state: Mutex<State>,
}
impl HudHost {
    pub fn new(config: Option<FixtureConfig>) -> Self {
        let (cancel, _) = tokio::sync::watch::channel(false);
        Self {
            config,
            state: Mutex::new(State {
                session: String::new(),
                backend_session: String::new(),
                new_topic: true,
                sequence: 0,
                busy: false,
                cache: vec![],
                cancel,
            }),
        }
    }
    pub fn open(&self) -> HudSession {
        use hmac::Mac;
        let mut state = self.state.lock().unwrap_or_else(|p| p.into_inner());
        let _ = state.cancel.send(true);
        let nonce = format!("{:?}-{}", std::time::SystemTime::now(), state.sequence);
        let digest = super::mac(
            &nonce,
            self.config
                .as_ref()
                .map(|c| c.token.as_str())
                .unwrap_or("unconfigured"),
        )
        .finalize()
        .into_bytes();
        let mut hex: String = digest.iter().take(16).map(|n| format!("{n:02x}")).collect();
        hex.replace_range(12..13, "4");
        hex.replace_range(16..17, "8");
        state.session = format!(
            "{}-{}-{}-{}-{}",
            &hex[..8],
            &hex[8..12],
            &hex[12..16],
            &hex[16..20],
            &hex[20..]
        );
        let (cancel, _) = tokio::sync::watch::channel(false);
        if state.backend_session.is_empty() {
            state.backend_session = state.session.clone();
        }
        state.new_topic = true;
        state.cancel = cancel;
        state.busy = false;
        state.cache.clear();
        state.sequence = 0;
        HudSession {
            version: 1,
            session_id: state.session.clone(),
            jarvis_licensed: false,
            audio_available: false,
            writes_available: false,
        }
    }
    pub async fn request(&self, request: HudRequest) -> Result<HudResponse, &'static str> {
        request.validate()?;
        let (mut cancel, backend_session, new_topic) = {
            let mut state = self.state.lock().map_err(|_| "unavailable")?;
            if state.session.is_empty() || request.session_id != state.session {
                return Err("stale_session");
            }
            if let Some((prior, response)) = state
                .cache
                .iter()
                .find(|(r, _)| r.request_id == request.request_id)
            {
                return if prior == &request {
                    Ok(response.clone())
                } else {
                    Err("request_conflict")
                };
            }
            if state.busy {
                return Err("busy");
            }
            if state.cache.len() >= 32 {
                return Err("session_limit");
            }
            state.busy = true;
            let new_topic = state.new_topic;

            (
                state.cancel.subscribe(),
                state.backend_session.clone(),
                new_topic,
            )
        };
        let read = async {
            let Some(config) = &self.config else {
                return Err("unavailable");
            };
            match request.operation {
                HudOperation::TaskList => fixture_request(config, "api/tasks", None, 3).await,
                HudOperation::PlannerToday => {
                    fixture_request(
                        config,
                        "api/agent/route",
                        Some(json!({"text":"برنامه امروز","mode":"chat"})),
                        3,
                    )
                    .await
                }
                HudOperation::ChatSend => {
                    fixture_request(
                        config,
                        "api/chat",
                        Some(json!({"message":request.text,"session_id":backend_session,"new_topic":new_topic})),
                        35,
                    )
                    .await
                }
            }
        };
        let result = tokio::select! {_ = cancel.changed()=>Err("cancelled"),value=read=>value};
        let mut state = self.state.lock().map_err(|_| "unavailable")?;
        if request.session_id != state.session {
            return Err("stale_session");
        }
        if request.operation == HudOperation::ChatSend && result.is_ok() {
            state.new_topic = false;
        }
        state.busy = false;
        state.sequence += 1;
        let (outcome, data) = match result {
            Ok(value) => {
                let status = if request.operation == HudOperation::ChatSend {
                    match value["status"].as_str() {
                        Some("ok") => "ok",
                        Some("mock") => "mock",
                        Some("timeout") => "timeout",
                        Some("cancelled") => "cancelled",
                        _ => "fallback",
                    }
                } else {
                    "ok"
                };
                (status, Some(value))
            }
            Err(reason) => (reason, None),
        };
        let response = HudResponse {
            version: 1,
            request_id: request.request_id.clone(),
            session_id: request.session_id.clone(),
            sequence: state.sequence,
            outcome: outcome.into(),
            data,
        };
        state.cache.push((request, response.clone()));
        Ok(response)
    }
}
#[cfg(test)]
mod tests {
    include!("hud_tests.rs");
}
