# NEXUS Desktop HUD Baseline v1.0

- Owner-approved official visual baseline: 2026-11-30.
- Decision: [ADR 0011](adr/0011-nexus-desktop-hud-baseline-v1.md), Accepted within its design-only scope.
- Dependency: [Desktop Foundation Draft PR #34](https://github.com/MAJIDDH/nexus-personal-assistan/pull/34), base commit `d3d2f606e0774e9ac4f8b94e84b29c1c94a86aca`.
- Publication: one HUD baseline commit on `codex/nexus-desktop-hud-baseline-v1`, stacked on `feat/nexus-desktop-foundation`; no PR merge is authorized.

## Identity and design policy

The current HUD is independent NEXUS work. JARVIS was a visual reference, not a source/asset dependency. No unlicensed proprietary JARVIS code or assets are included. Permission for a future original HUD integration is a separate decision. Do not redesign this baseline without explicit owner approval; fix bugs, improve usability/accessibility and connect new capabilities within this visual system.

Visual version **1.0** identifies this approved appearance, not the Cargo/Tauri application release version.

## Runtime images

These are real Windows client-area captures, not mockups. They contain only the independently rendered HUD and synthetic fixture data. Other applications, desktop background, keys and production data are excluded. Raw logs, EXE/target directories and remaining exploratory screenshots are not published.

![Baseline home](assets/desktop-hud-baseline-v1/home.png)

![Task panel, synthetic owner](assets/desktop-hud-baseline-v1/tasks.png)

![Compact layout](assets/desktop-hud-baseline-v1/compact.png)

## Architecture

```mermaid
flowchart LR
  HUD[Independent HUD renderer] --> IPC[Version 1 native IPC allowlist]
  IPC --> Host[Immutable synthetic fixture adapter]
  Host --> API[Existing NEXUS NestJS API]
  API --> Tasks[Owner-scoped Tasks / Planner]
  API --> Chat[ChatController / Context Manager / ModelService]
  Chat --> Local[Existing local Ollama or explicit mock status]
  API --> PG[Isolated synthetic PostgreSQL]
```

The adapter exposes `task.list`, `planner.today`, `chat.send`; no general tool execution or task/memory write command. Identity HMAC precedes bearer transmission; endpoints are fixed loopback paths, redirects/proxies disabled, responses bounded. Resets rotate presentation sessions while reusing and resetting one server conversation. Writes, ownership, memory consent and audit remain server responsibilities and are not weakened by this renderer.

The core uses cached Canvas 2D ring textures, at most 30 draw frames/second and DPR <= 1.25. It reacts to actual waiting/error states; hidden/reduced-motion rendering is gated, and the user can pause motion. No simulated microphone activity is shown.

## Real capabilities and limits

- Connected in the synthetic development fixture: authorized task list, deterministic today Planner, chat through existing ModelService.
- Visible but not connected in this HUD: memory/business management and full agent execution; existing web functionality remains available.
- Disabled: voice, browser/research agents and HUD write operations.
- Local qwen3:1.7b has produced successful real Persian responses and timeouts; its quality/stability is not certified by software tests.
- UI reset/cancellation tests establish rejection of stale results and pending-reset preservation, not proof that server inference stops after client disconnect.
- No installer/code signing, production authentication or primary database connection is introduced here.

## Dependencies and local execution

Windows 10 (tested build 19045), installed WebView2 runtime, Rust MSVC, MSVC C++ Build Tools/Windows SDK, Node.js and Docker with an already available `postgres:16-alpine` image. Existing desktop/API lockfiles define application dependencies; no new dependency is introduced for baseline registration. Ollama/qwen3:1.7b is optional and never downloaded by the launcher.

From repository root, after the existing API dependencies/build and desktop dependencies/build are available:

```powershell
$env:Path="$env:USERPROFILE\.cargo\bin;$env:Path"
cargo test --locked --manifest-path apps/desktop/adapter/Cargo.toml
node --test apps/desktop/test/*.test.mjs
npm --prefix apps/desktop run build
node apps/desktop/scripts/run-hud.cjs
```

EXE: `apps/desktop/src-tauri/target/release/nexus-desktop.exe`. The launcher sets the HUD flag and creates its own synthetic NestJS/PostgreSQL environment, choosing installed local Ollama or explicit mock. It does not read the main .env or connect to the primary database. Quit via Tray to release verified-owned fixture resources; hiding the window keeps them running. After a launcher crash, automatic cleanup is not guaranteed: inspect ownership labels before any cleanup.

The existing local `NEXUS HUD (isolated test)` shortcut invokes this launcher without a console. Machine-specific shortcuts/launch wrappers are not committed. Running the EXE without fixture configuration is disconnected; omitting the HUD flag preserves the Foundation renderer. Web is unchanged. Windows autostart is not enabled.

## Final verification

Final results, publication security review and screenshot hashes are recorded below after execution. Earlier implementation history and resource measurements remain in [local HUD report](NEXUS_DESKTOP_HUD_LOCAL.md); they are not silently replaced with new claims.

### Final checks on 2026-11-30

| Check | Actual result |
|---|---|
| Locked Rust adapter tests | 9 passed; 0 failed |
| JavaScript / asset-boundary tests | 6 passed; 0 failed |
| Native transport security scenarios | 7 passed |
| HUD through actual synthetic NestJS/PostgreSQL | 9 checks passed, including six fresh conversation resets |
| Foundation API ownership/disconnect/reconnect regression | 5 passed |
| Actual native HUD window | 8 groups passed; synthetic task ownership, Planner, truthful memory/agent status, mock notice/draft retention, motion/fullscreen; compact history/agent rectangles do not intersect |
| Legacy renderer | 4 interaction checks plus offline/connected states passed; Tray menu click itself remains unverified |
| Release build | Passed, locked, no public installer/bundle |
| Independent code/security review | No confirmed material issue in reviewed changes; scope and cancellation limitation documented |
| UI asset publication gate | Passed; fixed NEXUS-owned file allowlist and symlink rejection |

Fresh short resource sample: 7 processes including WebView children, 6.91 seconds, sampled peak working set 324.71 MiB, private memory 146.93 MiB, average total-machine CPU 1.81%, maximum observed GPU engine counter 4%. First visible window 2428 ms; connected legacy renderer observed at 3306 ms in its separate run. These are short local measurements, not lifetime peaks or a model benchmark; API/PostgreSQL/Ollama are excluded.

Tooling observed: Node v24.22.0, Rust 1.100.1, Docker 29.9.2. CI uses Node 22 and Windows latest; its result must be checked independently after publication. Native application dependencies remain Tauri 2 (Tray), serde/serde_json and the existing reqwest/rustls, HMAC/SHA-256 and Tokio adapter crates. Exact versions remain in existing lockfiles.

The final publication did not repeat real-model quality testing. Earlier local Ollama smoke/UI results include both success and timeout, preserved in the historical report. No external inference was sent.

### Reproduce detailed verification

```powershell
cargo build --locked --manifest-path apps/desktop/adapter/Cargo.toml --examples
node apps/desktop/scripts/verify-transport.cjs
node apps/desktop/scripts/verify-hud-api.cjs
node apps/desktop/scripts/verify-isolated.cjs
node apps/desktop/scripts/verify-hud-window.cjs
node apps/desktop/scripts/verify-window.cjs
node apps/desktop/scripts/measure-hud.cjs
```

Only the three reviewed PNGs and their SHA-256 manifest are published. Local logs, backups, credentials, shortcuts, compiled binaries, dependency/build directories and live fixture data stay outside the commit. See [publication security review](NEXUS_DESKTOP_HUD_BASELINE_V1_SECURITY.md).
