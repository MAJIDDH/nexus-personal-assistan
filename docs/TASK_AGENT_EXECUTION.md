# Task Agent Execution MVP

Implementation follows accepted ADR 0004 and the explicitly approved TaskAgentExecutor plan. Existing REST contracts, owner authentication, transactional validation, one-use approvals and task-trigger audit are preserved. No schema migration or external integration is needed.

## Boundaries

- Planning: the existing pure Persian router/parser handles task listing/details, creation, status changes, relative Tehran dates and ambiguity. Planning has no database/model access. Unknown IDs are never inferred.
- Capability policy: `TaskAgentExecutor` has an application-owned allowlist (`task.list`, `task.get`, `task.create`, `task.update`, `task.status`, `task.cancel-approval`, `task.execution.read`). Unknown capabilities fail closed. The UI manifest, body fields, model text and caller identity claims cannot grant permissions. Existing authenticated local owners retain their current task capabilities; per-user roles/scopes are not introduced.
- Validation/approval: existing `task-validation` and `TasksService.prepare` validate and canonicalize arguments, check ownership/current version and issue the same payload/owner/operation/version-bound, five-minute approval.
- Execution: existing task REST routes delegate through the executor into unchanged `TasksService` methods. Exact-payload approval consumption, row locks, task mutation, ownership version and trigger audit remain one PostgreSQL transaction. Replays, concurrency, cancellation, expiration and stale versions use existing rejection semantics. `task.update` remains available for backward compatibility, but no additional natural-language update grammar is added.
- Cancellation: the original owner-scoped cancellation endpoint remains. No automatic write retry or action based on model output exists. Ollama is optional for separate text chat and is not a dependency of the executor.

The executor is registered once alongside TasksService in TasksModule and exported to AgentModule. This avoids module cycles and duplicate policy or persistence implementations. Future gateways must call this application boundary with server-authenticated identity and existing approvals; they must not forward model-produced actions directly.

## Status contract

`GET /api/agent/tasks/status` is guarded by existing local authentication. It reads only the caller's latest task approval and returns server capabilities plus `latest: null | {operation,state,at}`. It does not expose approval IDs, payload digests, task content or another owner's state.

States: `awaiting_approval`, `succeeded`, `cancelled`, `expired`. A committed `used_at` proves that the existing task/audit transaction committed. An awaiting approval is never described as success. Ownership/version/payload checks are repeated on execution; an unused preview may become stale and need replacement. This is the latest *approval request* across existing task routes, not a complete execution log, the current task status or a real-time running indicator. Rejected/failed attempts are not persisted as new job records. On network failure the client reports uncertainty, clears stale success and never retries a write automatically.

Workspace adds a small status section using existing styles, with manual refresh and the existing task tool. All seven specialized agent definitions, navigation, robot, cables and confirmation controls remain intact. The snapshot refreshes on panel opening or explicit refresh; there is no background worker, scheduler, realtime event bus or new autonomous authority.

## Verification

- Unit/security tests: executor deny rules, deterministic plan with zero persistence/model calls, exact delegation, owner-scoped status, unavailable DB behavior; HTTP spoofed owner/capability/model claims and ambiguous commands.
- Frontend tests: strict status parsing, pending/failed responses cannot claim success; authenticated browser fixtures cover status states, failure clearing, logout, seven agent definitions, original approval/cancel/duplicate flows and mobile layout.
- Real local PostgreSQL: `test/task-agent-postgres.integration.ts` starts an ephemeral loopback API with fresh random synthetic owners/keys and a fail-on-use model. It creates one synthetic task, verifies parallel submission produces one success, rejects wrong owner/payload/operation, replay, stale version, cancellation and expiration, then verifies completed state and exactly one create/two status audit records. It never queries or updates customer tasks. Synthetic fixtures remain for inspection; keys exist only in the test process. No reset or cleanup deletion is performed.

Run from the repository root:

```powershell
npm --prefix apps/api test -- --runInBand --silent
npm --prefix apps/api run test:e2e -- --runInBand --silent
npm --prefix apps/web test
npm --prefix apps/api run build
npm --prefix apps/web run build
node apps/api/node_modules/typescript/bin/tsc --noEmit -p apps/api/tsconfig.json
```

Use `AI_PROVIDER=mock` only in the test process (restore the prior value afterward); do not overwrite `.env`. To run the real DB test from `apps/api`: `node -r ts-node/register/transpile-only test/task-agent-postgres.integration.ts`. It reads local configuration without printing secrets and refuses non-loopback database hosts. Browser fixtures: `apps/web/tests/task-agent-execution.smoke.cjs` and existing `backend-agent.smoke.cjs`, using the cached Playwright CLI on the local web server; all HTTP is intercepted.

## Remaining limits

Local bearer-key authentication is retained, without per-key roles, enrollment or rotation. A server nonce binds the operation but cannot cryptographically prove human presence; explicit UI confirmation remains essential. No persistent jobs, automatic retries, historical execution ledger, per-agent custom grants or operational specialized agents are introduced. Failed requests may leave an unconsumed preview; read current state/audit and obtain a new preview before another write when outcomes are uncertain.

## Changed files and verification record

Backend: `apps/api/src/agent/task-agent.executor.ts`, `task-agent.executor.spec.ts`, `agent.controller.ts`; `apps/api/src/tasks/tasks.controller.ts`, `tasks.module.ts`; `apps/api/test/agent-security.e2e-spec.ts`, `task-agent-postgres.integration.ts`.
Frontend: `apps/web/src/components/nexus/TaskAgentStatusPanel.tsx`, `AgentWorkspace.tsx`; `apps/web/src/lib/task-agent-status.ts`; `apps/web/tests/task-agent-status.test.mjs`, `task-agent-execution.smoke.cjs`.
Docs: this file and `docs/AGENT_WORKSPACE.md`.

Verified: 130 backend unit tests, 39 HTTP integration/security tests, 57 frontend unit tests, both production builds and no-emit TypeScript checks. The final real-PostgreSQL run passed 13 scenario groups with one synthetic task per run, zero model calls and no changes to pre-existing user data. Two successful real-DB runs in this development session retained two isolated synthetic tasks and their approvals/audit records; no cleanup/reset was performed. Browser fixtures passed truthful status handling, logout clearing, seven agents, original preview/confirmation/cancellation/duplicate/owner-isolation flows, and existing 1440/390px workspace regression. Browser traffic was synthetic only.

The real-DB test uses its own ephemeral API. Restart the regular local API with the new build to activate the added status endpoint there; no existing long-running API process was stopped by this change.
