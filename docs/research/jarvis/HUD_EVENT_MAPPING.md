# HUD protocol and NEXUS event mapping

Static source: JARVIS `35d78687622ac1083e60fccebfc4ddc567f121db`, ui/jarvis.html:1042–1084,1169–1172,1262–1276,1290–1313; core/hud.py:79–90; core/assistant.py:133–172. Reviewed 2026-11-29. Field names here are interface descriptions, not copied implementation.

## Existing wire contract

The original HUD opens ws://127.0.0.1:8765, sends get_config on open and reconnects after 1500 ms. JSON has a type discriminator but no version, request/session identity, authentication, replay sequence or explicit request acknowledgment. Python broadcasts outbound events to every client. There is no NEXUS WebSocket endpoint compatible with this today. A listening socket is not a secure connection despite the legacy label.

| Original backend → HUD event | Fields / meaning | Proposed NEXUS projection and honesty rule |
|---|---|---|
| state | state: idle/listening/thinking/speaking/error/offline | idle when quiescent; thinking only while pending work; error for actual failures; offline for unavailable connection. listening/speaking require real audio, not model text |
| level | numeric value | Clamp finite value to 0–1; zero without audio. Never invent mic activity |
| spectrum | bins array, level | At most 64 bounded finite bins. No waveform without authorized audio |
| user | text | Accepted user message; correlate request, no duplicate echo on reconnect |
| user_partial | text | Future real STT only; currently unsupported |
| jarvis_stream | text, cumulative display | Legacy expects cumulative text, not token deltas. Current chat is final JSON: do not claim real stream; future server streaming needs explicit contract |
| jarvis | text | Actual completed assistant text or clearly labeled operational report. Failures/fallback must not appear as real model replies |
| telemetry | cpu, mem | Optional actual host metrics with source/time; not model estimates. Unsupported metrics show unavailable |
| brain | name | Selected registry model/provider status; NEXUS identity stays primary; enabled ≠ connected |
| status | text | Separate transport/API/DB/model state; avoid generic SYSTEM ONLINE from one socket |
| mission | mission object | Authenticated run projection only: id/title/tag/status/steps, plus new detail panel carrying real evidence/version/unknown/incomplete |
| compact | on, label | Window presentation state only; cannot imply mission success |
| config | sanitized config | Safe status/capabilities/local presentation choices, never owner bearer/provider key/approval secret |
| pulse | no payload | Optional presentation cue; no synthetic claim clap detection works |
| boot_done | no payload | UI initialization complete only; does not prove DB/model readiness |

Original mission structure is produced by core/assistant.py:28–94: id, title, tag, status and steps with label/detail/state. HUD renders four cards and retires done/error after eight seconds. Preserve the look after licensing, but retain full records in a separate history/details panel; UI retirement must not delete audit or hide unknown outcomes. No permanent mapping of unknown/cancelled/paused/awaiting_owner into done/error is permitted. Extend the licensed view contract with explicit labels/states; this needs implementation and tests, not a silent lossy adapter.

| Original HUD → backend command | Proposed handler | Initial status / restrictions |
|---|---|---|
| text_command {text} | Native allowlisted route request → POST /api/agent/route, then explicit chat/read/preview branch | Proposed; existing API reused; no direct model execution |
| push_to_talk | Audio permission flow | Disabled until real audio adapter approved |
| stop | Cancel the selected pending conversation request | Not a global run/write rollback; task/run cancellation is separately scoped |
| get_config | Sanitized model/connection/preferences view | No keys, hashes, tokens or unrestricted settings dump |
| set_config {config} | Strict allowlist of local presentation preferences | Reject legacy API-key fields, arbitrary model IDs, remote enablement, DB/network/permission changes |
| win {action} | Native minimize/toggle_max/hide; allowlisted own window | Window-only capability; no subprocess/system command |
| quit | Desktop lifecycle | Confirm exit behavior for in-flight work; no shutdown of OS/external services |
| demo | Explicit isolated visual demo, if ever implemented | Disabled initially; never writes audit claiming real execution |
| Browser recording control | WebView permission/download policy | Disabled initially. It is local JS, not a backend event; deny getDisplayMedia/canvas recording/download unless separately approved |

Legacy screenshot recording at html:1186–1221 includes fallback from denied screen capture to canvas capture. Do not preserve that fallback as an implicit consent override: deny the recording feature until separately authorized. The original stop key stops speech, not durable missions; its new scope must be explained to users.

## Proposed internal protocol v1 (not implemented)

Use native IPC instead of emulating an unauthenticated localhost WebSocket. Request envelope: protocol_version, request_id, window_session, operation, validated payload. Host binds owner from authentication; UI-supplied owner/permissions/approved flags are never authority. Responses/events carry request_id, monotonic sequence, timestamp and explicit outcome. Cap at a proposed 64 KiB envelope, operation-specific tighter bounds, reject unknown fields/versions, bound active requests/queues and sanitize errors. Limits are design proposals, not existing configuration.

Session/window generation must invalidate stale async events on logout or reconnect. Discard duplicate/out-of-order presentation messages. Do not treat request_id as permission or invent idempotency for endpoints that lack it. API receipt, tool dispatched, verified result and unknown outcome are distinct. Poll only authenticated read/status endpoints initially with backoff and no overlapping requests; run GET may reconcile expired leases, so it is not a zero-state-change subscription mechanism.

Native IPC does not automatically solve malicious renderer requests. All sensitive operations retain server validation/approval; no arbitrary URL/body/headers, filesystem command or model code crosses the facade. The old WS endpoint/port must not remain an enabled fallback.

## Capability-to-component map

| NEXUS capability | HUD destination | Current implementation vs required work |
|---|---|---|
| Persian chat/context | Existing subtitle/input + expandable conversation history | Backend exists; desktop transport/RTL/history view adaptation proposed |
| Task list/details/priorities | Contextual task panel | Existing executor/API; desktop panel not connected |
| Task writes | Dedicated preview/confirmation surface | Existing server tokens; reuse exact fields/version, actual response only |
| Memory | Inspect/search/edit/delete panel with consent/source/expiry | Existing service/executor; no auto-storage from transcript |
| Today/tomorrow/Jalali planner | Expandable report, top-visible incomplete warning, source/count/details | Existing deterministic backend; no generated schedule or omitted warning |
| Seven agents | Agent directory/status drawer | Definitions preserved; cannot fit/represent them as four simultaneous mission cards |
| Synthetic autonomous runs | Activity cards + evidence/control details | Existing limited engine; migration/real tools remain gated |
| Business/content/Instagram/accounting | Business drawer under Agents | Preserve routes/status; content ownership P0 gap; accounting read-only interface is not live integration |
| Settings/model selection | Reworked safe settings view | Allowlisted model choices; independent remote consent; no API key input |
| n8n | Connection/status description only initially | No execute/enable/publish controls; owner policy unchanged |

Agent directory keeps: Social Trend Analyst; Competitor Analyst; Idea & Script Writer; Content Producer; Publishing & Calendar Manager; Engagement Manager; Accounting Inventory Agent (Ounce/Pejvak). Task/Memory/Planner tools remain accessible without adding or pretending operational capabilities to those seven definitions.
