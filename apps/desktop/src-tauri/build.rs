fn main() {
    assert!(
        std::process::Command::new("node")
            .arg("../scripts/check-hud-boundary.cjs")
            .status()
            .expect("HUD boundary checker unavailable")
            .success(),
        "HUD package boundary rejected"
    );
    println!("cargo:rerun-if-changed=../ui");
    println!("cargo:rerun-if-changed=../scripts/check-hud-boundary.cjs");
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "check_backend",
            "window_action",
            "hud_open",
            "hud_request",
        ]),
    ))
    .expect("desktop manifest validation failed");
}
