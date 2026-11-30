use nexus_desktop_adapter::{
    hud::{HudHost, HudOperation, HudRequest},
    FixtureConfig,
};
#[tokio::main(flavor = "current_thread")]
async fn main() {
    let host = HudHost::new(FixtureConfig::from_env());
    let s = host.open();
    let mut responses = vec![];
    for (index, operation) in [
        HudOperation::TaskList,
        HudOperation::PlannerToday,
        HudOperation::ChatSend,
    ]
    .into_iter()
    .enumerate()
    {
        let request = HudRequest {
            version: 1,
            request_id: format!("test-{index}"),
            session_id: s.session_id.clone(),
            operation,
            text: if index == 2 {
                Some("سلام نکسوس؛ فقط یک جمله کوتاه پاسخ بده.".into())
            } else {
                None
            },
        };
        responses.push(host.request(request).await.expect("HUD operation rejected"));
    }
    if std::env::args().any(|v| v == "--resets") {
        for i in 0..6 {
            let s = host.open();
            responses.push(
                host.request(HudRequest {
                    version: 1,
                    request_id: format!("reset-{i}"),
                    session_id: s.session_id,
                    operation: HudOperation::ChatSend,
                    text: Some("سلام".into()),
                })
                .await
                .unwrap(),
            );
        }
    }
    println!("{}", serde_json::to_string(&responses).unwrap());
}
