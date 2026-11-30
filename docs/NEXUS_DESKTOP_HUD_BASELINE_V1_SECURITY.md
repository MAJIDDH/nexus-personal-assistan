# NEXUS Desktop HUD Baseline v1.0 — publication security review

Date: 2026-11-30. Scope: the proposed HUD baseline diff over Desktop Foundation d3d2f60, its own UI/IPC/fixture/build/test files, baseline documentation and three synthetic client-area screenshots. This is a targeted review, not a full NEXUS penetration test or dependency vulnerability audit.

## Findings

No confirmed material vulnerability was found in this focused review. A separate read-only reviewer reached the same result for the HUD/native IPC/fixture/test/build-boundary code.

## Evidence and controls

- `adapter/src/hud.rs`: versioned operation enum/deny_unknown_fields, fixed three-operation allowlist, presentation session binding, request conflict/cache protection, busy guard and bounded session cache. No owner/URL/header/approval supplied by the renderer.
- `adapter/src/lib.rs`: loopback-only fixture configuration, nonce HMAC proof before bearer, no redirects/proxy, bounded JSON and deadline. Keys are held natively; renderer receives no credential.
- `src-tauri/src/main.rs`, capabilities and tauri.conf.json: local navigation only, restrictive CSP; no shell, filesystem, microphone or autostart plugin/permission.
- `ui/hud/app.mjs`: API/model strings inserted with textContent; model output has no execution path. Mock/fallback/timeout are explicitly distinguished from actual replies.
- `scripts/fixture.cjs`: independently named/labeled network, volume, credentials, two synthetic owners and migrations only on the created PostgreSQL. Cleanup verifies ownership labels. No main .env read or primary connection.
- `scripts/check-hud-boundary.cjs` and tests: fixed own-asset whitelist, symlink rejection, public bundling disabled. Build invokes this gate.
- Fresh native/HTTP tests exercise unauthorized protocol/operation attempts, owner exclusion, stale results, reset preservation, duplicate request behavior, redirects, proof failure, oversized/invalid JSON, timeout, disconnection and recovery.
- Screenshots are client-area-only captures from the synthetic fixture; visually inspected before publication. No JARVIS asset/code is included; no third-party ownership notice was removed.
- Proposed staged files are checked for environment/key/database/log/binary/archive/shortcut paths and high-confidence credential/private-key patterns. The check reports filenames/counts only, never matched secret text. Generated synthetic test literals are not owner credentials. Git publication is limited to the reviewed diff.

## Residual limitations

- Client stale-result/cancellation tests do not establish that server inference has stopped; no such guarantee is claimed.
- Local machine/process-environment compromise is outside this development adapter threat boundary.
- Fixture cleanup after a launcher/host crash is not guaranteed. Never remove resources without proving ownership.
- Local Ollama quality and timeout stability remain unapproved; no remote provider/key is enabled by this baseline.
- Memory/business/full agent HUD connections, production authentication, installer signing and actual Tray menu interaction are not certified here.
- Cargo dependency advisory scanning was not performed in this focused registration; Rust lockfiles/dependency versions were not changed. The Tokio sync feature uses an existing dependency.

## Release scope

Only development source, independent renderer, documentation and approved synthetic screenshots. No main database migration, actual user-data operation, n8n action, PR merge or deployment. The baseline Draft PR is stacked on unmerged Foundation PR #34; design acceptance is not approval to merge that dependency.
