# Desktop framework comparison

Reviewed official sources on 2026-11-29. No framework installed, launched or benchmarked. RAM ordering below is an architectural expectation, not measured MB values. Canvas complexity, backend processes, WebView/Chromium version and model load can dominate shell overhead.

| Criterion | PyWebView | Tauri 2 | Electron |
|---|---|---|---|
| Original HUD compatibility | High conceptual fit: same shell family as JARVIS, HTML/Canvas; no need to import its Python engine | High conceptual fit: same HTML/CSS/Canvas on WebView2; transport/window hooks need adaptation | High conceptual fit: Chromium HTML/Canvas; preload/IPC adaptation needed |
| Windows 10 | EdgeChromium needs compatible .NET/WebView2; explicitly require that renderer, never fall back to MSHTML | Official project lists Windows 10+; WebView2 required | Official project lists Windows 10+; bundles its Chromium |
| Expected resources | System WebView + Python/.NET host; lighter possibility, not guaranteed | System WebView + small Rust host; preferred candidate on 8 GB, must measure full process tree | Bundled Chromium/Node and multiple processes; generally greater package/runtime overhead; not automatically unusable |
| NEXUS fit | Adds Python packaging/runtime solely for UI | Adds thin Rust host; existing NestJS remains Node and business logic unchanged | Familiar TypeScript/Node host; easiest single-language native host path, but still keep API separate |
| Security primitives | Narrow Python bridge; session token documented for REST; audit bridge yourself | Per-window capability model, explicit commands/scopes and CSP; not an automatic server authorization system | contextIsolation, sandbox, nodeIntegration false, narrow preload; validate IPC sender |
| Main complexity | Python+Node deployment, renderer selection, freezing exclusions | Rust/C++ build toolchain, JS/native IPC, sidecar/resource packaging | Larger runtime/update surface, secure preload and process separation |
| Tray/window/startup | Additional host/tray/installer work; do not reuse JARVIS launchers | Native tray/window support; opt-in autostart plugin; NSIS/MSI packaging | Mature native window/Tray/login-item APIs; packaging tooling chosen separately |
| License/cost | BSD-3-Clause framework, no mandatory runtime subscription | Framework MIT/Apache where applicable; runtime free; tooling/signing distribution assessed separately | MIT framework; no mandatory runtime subscription; Chromium/Node notices required |
| Decision | Reserve for a deliberately short-lived prototype if Rust tooling is a blocker | **Recommended target**, subject to Win10 parity/performance/security prototype | **Fallback target** if Tauri/WebView2 fails parity or implementation cost outweighs resource savings |

No framework license grants permission to JARVIS UI. Framework logos also have independent licenses; use NEXUS-owned branding rather than borrowing framework/JARVIS assets without permission.

## Evidence and caveats

- [Tauri project](https://github.com/tauri-apps/tauri) documents HTML/JS hosting, system WebView, Windows 10+, native tray and installer support. [Prerequisites](https://v2.tauri.app/start/prerequisites/) describe Rust/C++ tooling and WebView2. Availability must be checked on the actual machine; do not assume an installation from the OS name alone.
- [Capabilities](https://v2.tauri.app/security/capabilities/) provide scoped native access; a permissive shell/HTTP command can still defeat least privilege. No remote origin receives native capability. [Node sidecar guide](https://v2.tauri.app/learn/sidecar-nodejs/) establishes feasibility, not a verified NestJS bundling recipe.
- [Windows installer guidance](https://v2.tauri.app/distribute/windows-installer/) offers WebView2 deployment choices; offline runtime inclusion increases installer size. Pin and test a supported framework/runtime pair; do not silently download or pin an obsolete runtime for size.
- [PyWebView engines](https://pywebview.flowrl.com/guide/web_engine.html) list Windows EdgeChromium and deprecated MSHTML fallback. [Security guide](https://pywebview.flowrl.com/guide/security.html) describes the session token, which is not NEXUS owner authentication. [Freezing guide](https://pywebview.flowrl.com/guide/freezing.html) warns bundlers can include unused dependencies. [Framework license](https://github.com/r0x0r/pywebview/blob/master/LICENSE) is BSD-3-Clause.
- [Electron platform support](https://github.com/electron/electron#platform-support) states Windows 10+. [Security guidance](https://www.electronjs.org/docs/latest/tutorial/security) requires isolating untrusted content, validating IPC and retaining sandbox protections. Do not load the HUD with Node integration or expose ipcRenderer wholesale. [Tray](https://www.electronjs.org/docs/latest/api/tray), [app lifecycle/login settings](https://www.electronjs.org/docs/latest/api/app), [license](https://github.com/electron/electron/blob/main/LICENSE).
- [Microsoft support policy](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-supported-operating-systems) currently covers Edge/WebView2 on Windows 10 22H2 until at least October 2028. Browser runtime updates do not substitute for OS security support/ESU. Target this owner's Windows 10 22H2 build explicitly and recheck policy before distribution.

## Selection experiment after approval

First a NEXUS-owned synthetic Canvas shell with no JARVIS asset, no API credential and no network; then, only after licensing, compare the original HUD on the shortlisted host. Measure total process-tree private bytes/working set, CPU/GPU, frame times, startup, minimized idle, DPI, media denial and installer footprint. No numeric RAM promises or visual parity PASS can be made before this experiment. PyWebView's similarity to the original launcher does not justify running JARVIS assistant/skills, and Electron's JS familiarity does not justify privileged renderer access.
