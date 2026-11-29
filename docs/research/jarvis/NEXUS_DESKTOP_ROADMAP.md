# NEXUS Desktop roadmap — Proposed

2026-11-29 owner direction replaces the previous robot-preservation/visual roadmap. Primary UI target: original licensed JARVIS HUD rebranded NEXUS. The existing web client stays as a secondary interface. P0 security/CI and every backend permission/approval requirement remain mandatory. This is analysis, not implementation authorization or ADR acceptance.

| Stage | Deliverable / likely future files | Dependencies and acceptance | Tests / risk / relative effort | Rollback |
|---|---|---|---|---|
| Gate L | Written UI/assets grant, scope/attribution manifest | Explicit rights to copy/modify/rebrand/redistribute in public repo and installer; third-party exclusions resolved | Provenance review; high legal risk; uncertain external wait | No import; retain existing web UI |
| P0 | Security/CI stabilization: API lock/workflows, content ownership, ADR reconciliation | Current API dependency findings reviewed/remediated; CI checks current migrations; data/auth branch conflicts resolved; no main migration without separate approval | Existing unit/e2e/PG + negative auth; high impact, medium effort | Small reviewed commits; no destructive rollback |
| D1 | New minimal desktop host/IPC, no JARVIS resources yet | Approval of Tauri/required toolchain; NEXUS-owned synthetic page; named narrow IPC, pairing/server identity plan; no arbitrary HTTP/shell/files | Win10/WebView2, sender spoofing, navigation/CSP, logout, resource benchmark; medium/high | Disable desktop; web unchanged |
| D2 | Original HUD import and NEXUS identity in future apps/desktop | Gate L + D1 + explicit implementation approval; upstream checksums/notices; minimal transport/RTL/control patches; preserve original artwork/animation | Visual baseline 1440/390/DPI, reduced motion/hidden idle, recording denied; high compatibility effort | Remove desktop artifact only; preserve approved source/patch manifest |
| D3 | Authenticated chat/reads and domain overlays | P0; reuse Router, context, model/remote guard, task/memory/planner contracts; trusted owner session; no automatic memory/remote consent | Synthetic/owner-scoped reads, dates/counts/incomplete, timeout/fallback, context switching; medium/high | Disable adapter operation; retain web |
| D4 | Existing write parity + run controls | Exact server previews/tokens, explicit confirmation, revocation, duplicate/unknown handling; no new write capability | Cross-owner, stale/version/payload change, repeated clicks, cancellation failure, restart/no replay; high security | Disable desktop writes/run dispatch, keep status reconciliation |
| D5 | Windows install/tray/startup | Per-user NSIS, WebView2 detection/explicit installer choice; single instance; startup opt-in; API attach mode first | Clean Windows10 VM, install/uninstall/upgrade, port conflicts, no auto-migration, no lost data, quit while pending; high packaging effort | Previous verified binary, preserve user data; no silent schema downgrade |
| D6 | Optional managed NestJS sidecar / real background worker | Separate lifecycle/security/packaging approval; fixed Node binary; validated own service identity; PostgreSQL remains external; durable worker/schema separately approved | Child-tree ownership, crash, lease/unknown, process shutdown, resource paths; high | Stop only owned process; reconnect existing service; preserve rows |
| Later | Persian voice, safe computer tools, Research Agent, Deep/Council | Separate grants/consents/models/benchmarks; original HUD controls remain disabled until real implementations | Persian STT/TTS, device privacy, hostile web/tool data, step/time/cost limits; very high | Per-tool/provider kill switch; text/web fallback |

## First implementation proposal, awaiting owner approval

P0 and Gate L can proceed as separately approved work streams. The first desktop experiment is D1 using an original NEXUS-owned synthetic page, not a clone or local load of JARVIS. It proves Tauri/WebView2 compatibility, bounded native IPC, server pairing design and resource use before investing in packaging. D2 is blocked until the requested UI license is actually granted. No workarounds based on reading from the local JARVIS directory are authorized now.

## Measurable release gates

- Owner verifies original licensed art/composition retained, identity changed without removing required notices, Persian input/history usable and web still available.
- No regression in owner isolation, memory consent/expiry, executor approvals, one-use/cancelled tokens or unknown reconciliation. No mock/animation represented as real execution.
- API and desktop pairing are authenticated; keys absent from renderer/logs/Git. Default native permissions deny filesystem/shell/clipboard/mic/capture/navigation. Remote transfer remains separately consented.
- Exact-head API/frontend/desktop/isolated-PG tests and builds; no unreviewed high dependency/security blocker. Resource limits are set from measurement, not invented MB targets.
- Installer does not install/start Docker/n8n/Ollama, apply migrations, enable startup, make external inference calls or change main data silently. Manual update/rollback and data retention behavior documented.

No account, license message, installer, framework install, runtime restart, Git publication or PR merge is performed by this plan. PR #32 remains the historical audit; a future documentation update to it is a separate publication action.
