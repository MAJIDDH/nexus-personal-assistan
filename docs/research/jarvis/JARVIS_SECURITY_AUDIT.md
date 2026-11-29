# JARVIS static security audit

Reviewed 2026-11-29. Local revision `35d78687622ac1083e60fccebfc4ddc567f121db`. No JARVIS code was executed.

## Scope and decision

NO-GO for running on the owner's session/browser or NEXUS resources. All 25 tracked files were inventoried; 14 Python files parsed without imports; launchers, HTML/JS and test harnesses inspected statically. The icon is an opaque binary, not malware-certified. Ignored virtualenv, model weights and installed transitive binaries were not certified. Static review is not a complete malware clearance.

## Critical, conditional

**J-01: permission bypass.** `core/config.py:80–86`, `core/skills.py:1786–1808`: explicitly enabled full control runs Claude from the home directory with `--dangerously-skip-permissions`. Model delegation can reach this worker (`assistant.py:411–438`). Impact: host-level available tools without NEXUS approval. Default and inspected local full-control flag are OFF; this is conditional capability, not an observed compromise. Never port it; use an isolated standard-user broker and narrowly approved tools.

## High

**J-02: unauthenticated control/observation.** `core/hud.py:18,40–50,69–77` accepts loopback WebSocket clients without a token/origin allowlist and broadcasts conversation events. `assistant.py:133–146` accepts text commands/config changes. Local processes can drive it; hostile-page access additionally depends on browser private-network protections. Loopback is not application authentication. Require session handshake, origin validation, schemas, limits and authenticated event filtering.

**J-03: model-to-executor trust violation.** `assistant.py:397–438` promotes plain DELEGATE text into a mission. `_delegate` invokes `Skills.run_agentic` (`skills.py:1771`) without the allow_agentic check used by the explicit skill at 1745–1747. A prompt/model error can trigger consequential work. `acceptEdits` plus cwd=workspace (1791–1794) is not an OS sandbox. Keep NEXUS's independent policy and payload-bound approval; never trust model approval.

**J-04: consequential desktop actions.** `skills.py:1522–1537` lock/sleep/shutdown/restart; 1563–1581 force-close; 1733–1742 recycle-bin deletion. There is no explicit confirmation protocol; allow_shutdown defaults true and lock/cancel-shutdown precede its check. Require default-deny capabilities and confirmation; do not test on the real desktop.

**J-05: remote privacy/cost.** `brain.py:374–442,552–575,700–759` automatically tries providers and replays history. `skills.py:950–1102` can send screens to remote vision/CLI; `speech.py:244–257` sends speech text to online edge-tts. No independent recipient/scope consent or budget gate is visible. Use explicit destinations and separate history/memory/screen/audio consent, with no silent remote fallback.

**J-06: application/file access.** `skills.py:778–819` accepts plausible arbitrary paths through os.startfile; `_launch` contains shell=True. Mapped known-app commands are constants, so arbitrary user-controlled shell injection in that particular sink was NOT demonstrated. Arbitrary path/executable/UNC opening remains ungoverned. Require approved roots, protocols, executable allowlists and a real OS boundary.

**J-07: vulnerable pins/supply chain.** OSV lookup covered 20 pinned direct requirements. Requests 2.32.3 is affected by [CVE-2024-47081 / GHSA-9hjg-9r4m-mvj7](https://osv.dev/vulnerability/GHSA-9hjg-9r4m-mvj7), fixed in 2.32.4; exploitability depends on netrc/auth/URL use. Pillow 11.2.1 falls in 11.2.0–<11.3.0 for [CVE-2025-48379](https://osv.dev/vulnerability/PYSEC-2025-61); codec/input applicability needs review. Other OSV aliases were returned, not counted as distinct confirmed vulnerabilities. Requirements lack a hashed transitive lock; setup upgrades pip and downloads models. Review resolved artifacts and hashes before any isolated run. Nothing was installed/upgraded here.

## Medium

**J-08: download/SSRF boundary.** `skills.py:653–760` scrapes results, follows redirects, downloads and auto-opens PDFs. Timeouts, 30 MB cap, sanitized filenames and PDF magic checks are positives, but do not block private/link-local/loopback destinations after DNS/redirects or malicious PDF content. Add egress/redirect/DNS validation, quarantine, no auto-opening. Filename traversal was NOT demonstrated. Oversize downloads can leave a truncated file with valid PDF magic.

**J-09: false completion/lifecycle.** `skills.py:1805–1818` does not verify subprocess returncode/semantic success before DONE; empty output can become “done”. `assistant.py:371–388` completes returned workers and removes RAM missions. No durable lease, replay protection or outcome reconciliation. Use verified results and unknown states; timeout does not prove all descendant side effects stopped.

**J-10: plaintext config.** `config.py:90–108` serializes API fields to JSON and assigns loaded attributes without strict value types. Gitignore exclusion and boolean-only key status (`assistant.py:480–493`) are useful; env keys can still be saved later. Keep secrets in OS/server storage and outside serialized settings.

**J-11: sensitive device channels.** `skills.py:1107–1166,1249–1257,1301–1325`, `voice.py:103–139` provide recording, screen/clipboard/keyboard access and a warm mic without resource-level consent/lifetime isolation. Require indicators, activation, stop/revoke and retention policy.

## Low / reliability

**J-12: HUD trust/accessibility.** `ui/jarvis.html:1108–1114` escapes title/labels/details but interpolates step state into a class without enum validation; an exploitable untrusted source path was not established. Line 1052 calls an unauthenticated link SECURE. CSS reduced-motion exists at 261, but Canvas RAF at 531–563 continues.

Math uses an AST-limited evaluator (`skills.py:162–199`), not arbitrary eval. Some process/audio timeouts, serialization and download bounds exist. No obfuscated malware loader was identified in reviewed text; this is not a safety guarantee.

Dynamic tests remain BLOCKED: smoke.py reaches real providers; offline tests still import desktop modules; HUD tests evaluate embedded JS. A future run needs a disposable non-admin VM/account, no private mounts/keys/mic, denied network and a reviewed harness. No sandbox was provisioned here.
