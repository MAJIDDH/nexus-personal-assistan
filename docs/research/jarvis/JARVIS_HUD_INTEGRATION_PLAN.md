# Original JARVIS HUD integration plan — Proposed

2026-11-29. Primary target is the original UI, subject to a compatible license grant. No source/asset has been copied, modified, loaded or published in this phase. Local JARVIS remains reference-only.

## Component inventory and Python coupling

| Component | Original location | What must be preserved / disconnected |
|---|---|---|
| Canvas rendering | ui/jarvis.html:455–952 | Preserve original reactor, orbits/radar/grid/frequency bars/particles/ripples/lightning/veil and lerp behavior; detach transport, not redraw a replacement |
| State palettes | html:468–509 | Six visual states; translate only from real activity; no speaking/listening without audio |
| Captions/transcript | html:958–989 | User/partial/final/cumulative assistant text; improve Persian direction and accessible history without altering central composition |
| Clock/telemetry | html:995–1005 | Clock must explicitly use Asia/Tehran; actual metrics only; current clock follows local browser settings |
| Boot/connection | html:1018–1054 | Visual boot is not service readiness; replace misleading SECURE label with verified transport/API/model status |
| Activity cards | html:1090–1144 | Original visual cards/compact glow; add faithful paused/cancelled/unknown/awaiting-owner states and persistent details |
| Input/shortcuts | html:1162–1180,1283–1295 | Existing floating input; Persian/IME/RTL; Space outside typing must not falsely activate nonexistent mic |
| Screen recorder | html:1186–1221 | Device capture + MediaRecorder/download, independent of Python; disable until separate approval, no fallback around denial |
| Settings | html:1226–1277 | Model display and safe preferences only; remove/disallow key submission and unsupported voice controls after permission to modify |
| Window controls | html:1299–1313; run.py:54–145 | Native adapter replaces Python window callbacks; no Python Assistant process needed |
| Host bridge | core/hud.py; assistant.py:133–172 | Replace unauthenticated WS with scoped native IPC; do not port Python server |
| Styling/assets | html inline CSS/JS, icon in assets | Review every asset/font/brand provenance; main HTML has no external script/link/image tags in inspected source; renderer fonts may vary by machine |

The original launcher provides frameless/easy-drag, always-on-top, fullscreen, tray and compact/restore. Those are host concerns, not requirements to retain JARVIS brain, config, skills, microphone or subprocess paths. CSS reduced-motion exists but Canvas continues RAF: a licensed adaptation needs a real pause/low-motion policy without replacing the core artwork.

## Local in-place feasibility — analysis only

After permission and separate execution approval, a trusted shell could read the existing local HTML and attach a host transport instead of running run.py. It still executes the page's JavaScript, automatic socket attempts and media controls; “local file” is not safe by definition. Do not launch it now. A transparent compatibility listener on 8765 would retain an unauthenticated, unversioned contract and is not the recommended architecture.

Recommended licensed adaptation: record the exact upstream revision/checksums and grant, vendor only approved UI/assets into a future apps/desktop frontend resource directory, retain notices, and make a narrow patch replacing transport/window hooks, branding, Persian fields and unsafe/unimplemented controls. Maintain an upstream-to-local patch manifest so fidelity and attribution can be audited. This is future work, not permission to copy today. Rebranding does not remove copyright notices or grant Marvel/third-party trademark rights.

## Request flow

1. Owner authenticates through trusted native host; no API provider key enters HUD.
2. Input → versioned facade → validated native operation → existing authenticated agent route.
3. Deterministic reads/planner render actual report, source/count/completeness. Ambiguity/unsupported remain operational messages, never fall through silently to chat.
4. Chat-only route → existing ModelService/Context Manager/Remote Guard. The current endpoint returns final JSON; show pending then final output. No simulated token stream or synthetic voice.
5. Write preview → dedicated review surface → explicit owner choice → existing Executor endpoint and server approval token; unchanged payload/version. Cancel uses existing server revocation and reports failures.
6. Unknown, timeout, fallback or cancelled outcomes retain their real semantics. Model text cannot generate a win/system/tool command. No automatic write replay after restart/reconnect.

## Seven agents and domain workspaces

Keep the seven definitions/statuses in an expandable directory, not permanent new dashboard grids. Use existing mission cards only for actual run instances. Task/Memory/Planner, business/content and accounting details open in contextual drawers or trusted secondary desktop windows, leaving the central art visible where possible. Preserve existing web routes as a secondary client; shared domain components need a transport injection seam before native reuse, not an untrusted iframe with broad IPC.

The accounting connector remains an unintegrated read-only interface. Instagram/content roles are not publishing credentials. Existing content-ideas ownership gaps must be fixed in P0 before owner-sensitive exposure. Autonomy currently runs synthetic fixtures; no live mission or research claim is added by displaying a card.

## Visual and security acceptance after implementation approval

Compare licensed baseline to desktop at 1440 and 390, plus realistic desktop minimum size and 125/150% DPI. Preserve art/layers/timing within a documented performance mode; no unexpected clipping or hidden approval/incomplete warning. Keep Persian shaping, IME, focus trap/restore, accessible close/keyboard and reduced motion. Evaluate full process-tree CPU/RAM/GPU and minimized idle. Gate microphone/recording/clipboard/remote navigation. Run authenticated Task/Memory/Planner regression, stale/changed/cancelled approvals, cross-owner and repeated-click tests. Separate visual fidelity from backend correctness; neither has been tested here.

See [architecture](NEXUS_DESKTOP_ARCHITECTURE.md), [complete event table](HUD_EVENT_MAPPING.md), [framework decision](DESKTOP_FRAMEWORK_COMPARISON.md) and [new roadmap](NEXUS_DESKTOP_ROADMAP.md).
