#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use nexus_desktop_adapter::hud::{HudHost, HudRequest, HudResponse, HudSession};
use nexus_desktop_adapter::{BackendStatus, FixtureConfig};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};
#[tauri::command]
fn hud_open(host: tauri::State<'_, HudHost>) -> HudSession {
    host.open()
}
#[tauri::command]
async fn hud_request(
    host: tauri::State<'_, HudHost>,
    request: HudRequest,
) -> Result<HudResponse, &'static str> {
    host.request(request).await
}
struct State {
    config: Option<FixtureConfig>,
    busy: std::sync::atomic::AtomicBool,
}
#[tauri::command]
async fn check_backend(state: tauri::State<'_, State>) -> Result<BackendStatus, &'static str> {
    use std::sync::atomic::Ordering;
    if state.busy.swap(true, Ordering::SeqCst) {
        return Err("درخواست قبلی پایان نیافته است.");
    }
    let result = nexus_desktop_adapter::check_backend(state.config.as_ref()).await;
    state.busy.store(false, Ordering::SeqCst);
    Ok(result)
}
#[tauri::command]
fn window_action(window: tauri::WebviewWindow, action: &str) -> Result<(), &'static str> {
    match action {
        "minimize" => window.minimize(),
        "hide" => window.hide(),
        "drag" => window.start_dragging(),
        "fullscreen" => window
            .is_fullscreen()
            .and_then(|value| window.set_fullscreen(!value)),
        _ => return Err("unsupported"),
    }
    .map_err(|_| "window unavailable")
}
fn main() {
    tauri::Builder::default()
        .manage(HudHost::new(FixtureConfig::from_env()))
        .manage(State {
            config: FixtureConfig::from_env(),
            busy: std::sync::atomic::AtomicBool::new(false),
        })
        .invoke_handler(tauri::generate_handler![
            check_backend,
            window_action,
            hud_open,
            hud_request
        ])
        .setup(|app| {
            let mut config = app.config().app.windows[0].clone();
            if std::env::var("NEXUS_DESKTOP_HUD").ok().as_deref() == Some("1") {
                config.url = tauri::WebviewUrl::App("hud/index.html".into());
                config.title = "NEXUS · Intelligent Core".into();
                config.width = 1180.0;
                config.height = 660.0;
                config.decorations = false;
                config.center = true;
                config.min_width = Some(900.0);
                config.min_height = Some(620.0);
            }
            tauri::WebviewWindowBuilder::from_config(app, &config)?
                .on_navigation(|url| {
                    url.scheme() == "tauri"
                        || (url.scheme() == "http" && url.host_str() == Some("tauri.localhost"))
                })
                .build()?;
            let show = MenuItem::with_id(app, "show", "Show NEXUS", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "Hide NEXUS", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit NEXUS", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;
            let mut pixels = vec![0u8; 16 * 16 * 4];
            for p in pixels.chunks_exact_mut(4) {
                p.copy_from_slice(&[0, 180, 220, 255]);
            }
            TrayIconBuilder::new()
                .icon(tauri::image::Image::new_owned(pixels, 16, 16))
                .tooltip("NEXUS Foundation — isolated test")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                        }
                    }
                    "hide" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("NEXUS desktop initialization failed");
}
