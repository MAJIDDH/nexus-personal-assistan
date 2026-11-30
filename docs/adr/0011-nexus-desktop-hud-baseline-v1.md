# ADR 0011: NEXUS Desktop HUD Baseline v1.0

- Status: Accepted
- Date: 2026-11-30
- Decision owner: NEXUS project owner
- Approval: explicit owner approval of the current appearance and authorization to record/publish this baseline in the project conversation.
- Dependency: Desktop Foundation, Draft PR #34, commit d3d2f606e0774e9ac4f8b94e84b29c1c94a86aca.

## Context and problem

The owner approved the independently implemented local HUD and selected it as the official visual baseline. Repeated redesign would divert effort from intelligence, autonomy, memory and voice. This decision accepts the appearance; it does not certify unfinished capabilities or authorize production access.

## Requirements and constraints

Preserve the existing web application, NEXUS backend, Executor approvals, ownership, memory consent and audit. Publish no secrets, personal data, unlicensed source/assets or runtime databases. No PR is merged by this decision.

## Options considered

1. Continue redesigning: rejected for the current development scope.
2. Adopt the independent NEXUS renderer: selected.
3. Import the original JARVIS HUD: not selected; permission has not been established.

## Decision

Record the current renderer as **NEXUS Desktop HUD Baseline v1.0**, the official NEXUS visual baseline. The Canvas/CSS/HTML/JavaScript implementation is independent NEXUS work. JARVIS was a visual reference only: no proprietary/unlicensed JARVIS source, images, audio, fonts or other assets are incorporated. Local availability is not a license. Do not remove third-party notices or infer permission from this acceptance.

Future visual changes are limited to bug fixes, usability/accessibility improvements and connecting capabilities. A redesign requires a new explicit owner decision. Future licensed renderers may implement the same HUD adapter contract, subject to a separate provenance/license review; the core must not be rewritten for a renderer.

## Consequences and trade-offs

The Tauri/WebView2 host and versioned IPC remain replaceable. The current HUD exposes task reads, today's deterministic Planner and chat against an isolated synthetic backend. Memory/business management and full agent execution remain in the web application; unconnected HUD panels and voice/research/browser features are labeled truthfully. This is a development baseline, not production readiness.

## Security and privacy impact

Allowlisted native operations only; no arbitrary URL, owner, credentials, code or approval from the renderer. Server authorization remains authoritative. Model text is inert data. Local rendering uses textContent, restrictive CSP and no remote dependencies. Build-time asset allowlisting rejects unexpected assets/symlinks. Publication is restricted to reviewed source, documentation and client-area screenshots of synthetic data.

## Operations and cost impact

Reuse installed Rust/MSVC/WebView2/Node/Docker tooling. No new service, paid provider, API key or external inference is enabled. Version 1.0 is the visual baseline version; existing executable/package versions are unchanged.

## Migration, rollback, and exit strategy

No database migration or real-data change. The legacy Foundation launcher and web UI remain. Omitting NEXUS_DESKTOP_HUD=1 opens the prior Foundation renderer. The HUD launcher owns its synthetic network, volume and credentials; quit from Tray for verified cleanup. Never delete resources based on a name alone.

## Verification and follow-up

See [baseline record](../NEXUS_DESKTOP_HUD_BASELINE_V1.md) for screenshots, dependencies, commands and final test evidence. Local Ollama previously produced both successful responses and timeouts; baseline acceptance is not a model-quality guarantee. UI reset/stale-response tests do not prove backend inference cancellation. ADRs 0009 and 0010 retain their own statuses and are not accepted by this design decision.
