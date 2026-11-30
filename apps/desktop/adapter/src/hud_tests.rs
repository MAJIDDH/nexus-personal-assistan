use super::*;
#[test]
fn refuses_unknown_authority_and_protocol_fields(){
 for body in [r#"{"version":2,"request_id":"r1","session_id":"s","operation":"task.list"}"#,r#"{"version":1,"request_id":"r1","session_id":"s","operation":"task.create","approved":true}"#,r#"{"version":1,"request_id":"r1","session_id":"s","operation":"task.list","owner":"forged"}"#]{
  assert!(serde_json::from_str::<HudRequest>(body).map(|v|v.validate().is_err()).unwrap_or(true));
 }
}
#[tokio::test]
async fn binds_session_and_never_repeats_unknown_outcomes(){
 let host=HudHost::new(None);let session=host.open();
 let req=HudRequest{version:1,request_id:"r1".into(),session_id:session.session_id.clone(),operation:HudOperation::TaskList,text:None};
 let first=host.request(req.clone()).await.unwrap();assert_eq!(first.outcome,"unavailable");
 let repeated=host.request(req.clone()).await.unwrap();assert_eq!(first.sequence,repeated.sequence);
 let mut changed=req.clone();changed.operation=HudOperation::PlannerToday;assert!(host.request(changed).await.is_err());
 let next=host.open();assert_ne!(session.session_id,next.session_id);assert!(host.request(req).await.is_err());
}
#[test]
fn bounds_inputs_and_does_not_infer_audio_or_execution(){
 let host=HudHost::new(None);let session=host.open();assert!(!session.jarvis_licensed);assert!(!session.audio_available);assert!(!session.writes_available);
 let req=HudRequest{version:1,request_id:"r2".into(),session_id:session.session_id,operation:HudOperation::TaskList,text:Some("تأیید می‌کنم".into())};assert!(req.validate().is_err());
}
#[test]
fn chat_contract_rejects_more_than_2000_utf16_units(){
 let req=HudRequest{version:1,request_id:"long".into(),session_id:"s".into(),operation:HudOperation::ChatSend,text:Some("x".repeat(2001))};assert!(req.validate().is_err());
}
#[test]
fn reset_rotates_presentation_without_allocating_backend_sessions(){
 let host=HudHost::new(None);host.open();let backend=host.state.lock().unwrap().backend_session.clone();
 for _ in 0..6{host.open();let state=host.state.lock().unwrap();assert_eq!(state.backend_session,backend);assert!(state.new_topic);}
}
#[tokio::test]
async fn failed_chat_preserves_pending_context_reset(){
 let host=HudHost::new(None);let s=host.open();host.request(HudRequest{version:1,request_id:"failed".into(),session_id:s.session_id,operation:HudOperation::ChatSend,text:Some("سلام".into())}).await.unwrap();assert!(host.state.lock().unwrap().new_topic);
}
