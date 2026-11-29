# NEXUS Desktop architecture — Proposed

Date: 2026-11-29. Owner direction supersedes the previous requirement to retain the robot UI. This document approves no implementation, dependency installation, license acceptance, deployment or database migration. The existing web app remains available; it must not be deleted.

## Recommendation and boundary

Prefer **Tauri 2 + WebView2**, hosting the **original licensed JARVIS HUD**, with a small native Desktop Adapter forwarding allowlisted requests to the existing NestJS API. Preserve its Canvas reactor, animation layers, palettes and cinematic composition; rebrand/localize only after license clearance. Do not recreate a visually similar substitute as the primary plan. Do not run JARVIS Python, Skills, Brain, voice, WebSocket server or configuration loader.

The HUD's browser APIs are not inherently tied to Python. Its real dependencies are message ingress/egress, native window actions and optional media. Tauri can host HTML/CSS/JS and expose narrowly scoped IPC; that is architectural feasibility, not tested visual parity on this device. Original source is neither copied nor loaded in this phase.

```mermaid
flowchart TD
  HUD[Licensed original HUD / NEXUS identity] --> Facade[Versioned JS transport facade]
  Facade --> IPC[Tauri IPC / sender and schema validation]
  IPC --> Adapter[Native Desktop Adapter]
  Adapter --> API[Existing authenticated NestJS API]
  API --> Router[Existing Router / Context Manager / ModelService]
  API --> Executors[Task / Memory Executors and approval]
  API --> Runs[Synthetic run store / audit]
  Router --> Guard[Remote Guard / existing providers]
  Executors --> PG[Existing PostgreSQL]
  Runs --> PG
  Adapter --> Window[Allowlisted window and tray controls]
  Web[Existing secondary web interface] --> API
```

The adapter is transport/window lifecycle code, not another orchestrator, memory store, model gateway or tool executor. PostgreSQL, Ollama and n8n remain existing services. The desktop is a standalone window/application, not initially an all-in-one offline installation of every backend dependency.

## Proposed interfaces and authentication

- Packaged local HUD only; deny arbitrary navigation/new windows, remote privileged content, shell, filesystem, clipboard and device access by default. Display model/task/memory strings as text; never evaluate output or promote DELEGATE/tool text into authority.
- The original HTML has inline JavaScript/styles and a hardcoded WebSocket connection. After licensing, use a reviewed hash-based CSP or separate approved scripts; never enable unsafe-eval or broad connect-src merely for compatibility. Rendering connects through native IPC, not direct provider/API sockets. A generic injected WebSocket replacement is not the security design.
- Native commands are named operations, not a generic fetch(url, headers, body), arbitrary HTTP proxy, executable launcher or eval interface. Validate sender/window, command, version, size, IDs and allowed payload fields. Native capabilities are restricted per window; backend authorization is always authoritative.
- A user enters the existing owner credential through a trusted native login flow. Native host keeps it in session memory; persistent storage, if separately approved, uses Windows-protected credential storage. Never include owner bearer or provider keys in renderer events, URLs, settings, logs or error text. Provider keys stay exclusively in NestJS.
- The host authenticates each forwarded request as that owner; owner IDs in renderer messages are ignored/rejected. On logout/owner change abort reads, dispose temporary context, clear panels/subscriptions/cached previews and remove native session data. Reauthenticate after restart by default.
- API origin/port is trusted configuration, not model/UI-controlled. Plain loopback and a successful health response alone do not authenticate a server. Use the known owner-scoped contract plus an approved server-identity/pairing mechanism before releasing credentials. A pinned application handshake or protected per-launch channel requires a separate small security design; no current endpoint is claimed to provide it. Until then, do not auto-discover or send credentials to arbitrary port listeners.
- First slice uses an already-running trusted local API. Later packaging can start a bundled Node/Nest process with fixed executable/arguments, sanitized environment, per-launch ownership and identity. It must not adopt/kill another service merely because it occupies port 3000. No start command may run migrations automatically.

## Commands, approvals and unknown results

Text goes once through POST /api/agent/route. Only an explicit chat route goes to POST /api/chat; operational clarification/errors never silently fall through to a model. Preserve session_id, new_topic, selected model, timeout and separate memory/remote consent. Current chat is final JSON, not token SSE. Initially show thinking and then the actual final text; no synthetic token generation, voice or fake tools.

For writes, reuse server preview, exact payload/version and approval token, explicit confirmation and cancellation endpoints. Native UI must offer a clear review surface and duplicate-click guard; it cannot mint approval tokens or execute a proposal merely from an event. A compromised renderer remains a risk: use a dedicated, constrained confirmation surface containing backend-validated data, not model HTML, and require the existing server token binding. UI gestures alone are not cryptographic authorization. Closing a panel is not proof of server cancellation; report revocation failures honestly.

Request IDs correlate views, not universal idempotency. Use backend idempotency only where implemented; never automatically retry task/memory writes, run creation/advancement or unknown outcomes. Transport cancellation must not turn an ambiguous write into a definite failure. Read/reconcile state first. Do not translate the legacy stop button into cancelling every run or invalidating unrelated previews.

## Domain panels and web preservation

Retain existing domain UI/controller contracts: an agent directory overlay, task list/details/preview, Memory management, planner report with sources/counts/incomplete warning, business/content panels and settings. After approval, extract or reuse domain components with an injected desktop transport rather than duplicate their business rules. Do not embed arbitrary remote pages in a privileged HUD. Opening the existing web app separately is a fallback, not a claim desktop panels already work.

Seven agent definitions remain definitions with implementation status; four mission cards are not the agent registry. Real mission details use authenticated run reads, backend version/state, evidence and unknown/paused/cancelled semantics. Today autonomous execution is synthetic and its real-data tool seams are disabled; schema 012 is only proposed. Never label a fixture run as completed real work.

## Windows lifecycle and distribution

Single instance, frameless main window, keyboard-accessible drag/minimize/maximize/restore/close; optional always-on-top and compact mode. Tray: Show, Hide, connection status, Pause supported runs, Quit. OS window controls are separate from agent permissions. Close-to-tray is opt-in and explained; Quit must not stop externally managed PostgreSQL/n8n/Ollama or kill unrelated Node processes. Reconcile in-flight unknown results rather than claim cancellation. Do not promise background run progress after HUD close: current run pumping is UI-driven.

Frameless drag regions must exclude buttons, text fields and scroll panels; do not mechanically transfer pywebview easy_drag. Use Persian-capable system-font fallback first, correct shaping/RTL and bidi-isolated IDs, without unauthorized font copying. Keep the main Canvas coordinate system unchanged; localize captions/panels rather than mirroring the artwork. Do not duplicate server Persian parsing in the native host.

Startup is OFF by default, separately opt-in and reversible; start only the UI at login, without auto-migration, microphone, remote inference, work execution or consent grant. Initial installer: per-user NSIS EXE; MSI optional. Check WebView2 presence/version and offer an explicit runtime installation decision; no invisible downloads. User data stays outside Program Files and is preserved by uninstall by default. Signing/update credentials and certificates are a separate owner decision; no paid signing assumed. Initially manual verified updates; future updater must verify signatures and never silently migrate data.

Future packaged API: fixed Node runtime plus compiled NestJS/assets/migrations, health/lifecycle supervisor, bounded shutdown and log redaction. Tauri sidecar support is not proof NestJS can be packaged unchanged: dynamic module/resource paths and Node packaging require isolated tests. Docker Desktop/PostgreSQL/n8n are not secretly bundled or reconfigured by the UI installer.

## Validation gates

License → P0 security/CI → framework-only synthetic shell → approved HUD import/rebrand → authenticated read panels → confirmed write parity → packaging/lifecycle. Test renderer injection, IPC sender spoofing, model commands, cross-owner reads, stale/changed/cancelled previews, repeated clicks, restart, failed revocation, offline/timeout/unknown, CSP, device denial and source provenance. Compare exact licensed visual baseline at 1440 and 390, 125/150% DPI, keyboard/RTL/reduced-motion, CPU/GPU/RAM. No such integration/installer test has run in this documentation phase.

Official framework evidence is in [comparison](DESKTOP_FRAMEWORK_COMPARISON.md); protocol details in [event mapping](HUD_EVENT_MAPPING.md); license gate and draft request in [requirements](JARVIS_LICENSE_REQUIREMENTS.md).
