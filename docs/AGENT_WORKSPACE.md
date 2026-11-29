# Agent Workspace

The six home nodes are Agents, Chat (`assistant`), Tasks, Memory, Calendar and Settings. Robot rendering, cable slots, existing task execution, memory and chat contracts are unchanged. Content Ideas (`ideas`), Business Management (`gallery`) and Instagram are reached through Agents; automation and analytics remain available there as secondary tools.

`apps/web/src/lib/agent-registry.ts` is immutable declarative UI metadata, not a server permission grant or agent executor. Seven agents describe dependencies, capability permission identifiers, sensitivity and actual readiness. No scheduler, external publishing, trend collection, competitor analysis, media generation or engagement transport is implemented. The writer links to the existing shared manual idea form; it does not imply owner isolation or agent approval support for that legacy endpoint.

Low-risk existing reads run when the authenticated user opens their tool. Existing task writes still use server preview, explicit approval, cancellation, one-use tokens, ownership validation and audit. Sensitive or unimplemented capabilities cannot execute through the registry. Model text never executes actions.

Calendar reads the existing owner-scoped task API and displays dated active tasks in Asia/Tehran. The API returns at most 200 tasks before UI filtering, so this is explicitly a bounded sample, not a complete calendar or external synchronization. Settings reuses the existing local session and opt-in memory context; secrets are not persisted by this UI.

`apps/api/src/accounting/accounting-connector.ts` defines a read-only future Ounce/Pejvak boundary. Its unregistered stub always returns `not_configured`, never fabricated inventory. It exposes no writes, route, transport, credentials or provider integration. A future real adapter must validate server identity, explicit sensitive-read approval and audit before transport; the interface alone does not enforce these policies.

Browser checks use synthetic HTTP fixtures only. No database writes or external services are needed.

## Verification and changed files

Implementation: `apps/web/src/lib/agent-registry.ts`, `modules.ts`; `apps/web/src/components/nexus/AgentWorkspace.tsx`, `ModuleNodes.tsx`, `Shell.tsx`; `apps/web/src/App.tsx`, `styles.css`; `apps/api/src/accounting/accounting-connector.ts` (unregistered contract only).
Tests: `apps/web/tests/agent-registry.test.mjs`, `workspace-navigation.test.mjs`, `agent-workspace.smoke.cjs`, `agent-home.smoke.cjs`; `apps/api/src/accounting/accounting-connector.spec.ts`. Existing `backend-agent.smoke.cjs` was run without modifying its assertions.
Verified: 55 frontend unit tests, 124 backend unit tests, 36 mocked backend integration/security tests, frontend and backend builds, TypeScript no-emit checks. Browser: 1440px and 390px, seven agents, unavailable controls, child-tool navigation, local-login gate, Chat mode selection, no overlapping home modules or horizontal overflow. Existing synthetic browser regression passed server preview/cancel, duplicate prevention, owner switching, memory opt-in and model-text inertness with zero real DB writes. Reduced-motion preference was exercised; no robot animation code changed. Screenshots: `output/agent-home-1440.png`, `agent-home-390.png`, `agent-workspace-1440.png`, `agent-workspace-390.png`.

## Task Agent Execution MVP

The server-side TaskAgentExecutor now enforces its own capability allowlist and reuses the existing task APIs, validations, ownership checks, one-use approval transaction and audit. Workspace displays the latest authenticated task approval outcome via `GET /api/agent/tasks/status`; pending, cancellation, expiry and connection errors never count as success. This is an explicit-refresh snapshot across existing task routes, not a new operational eighth specialized agent or running-job system. Seven registry definitions and the current design remain unchanged. See `docs/TASK_AGENT_EXECUTION.md` for boundaries, status semantics and tests.
