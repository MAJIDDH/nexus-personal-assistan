#[tokio::main(flavor = "current_thread")]
async fn main() {
    let config = nexus_desktop_adapter::FixtureConfig::from_env();
    let status = nexus_desktop_adapter::check_backend(config.as_ref()).await;
    println!(
        "{}",
        serde_json::to_string(&status).expect("status serialization")
    );
}
