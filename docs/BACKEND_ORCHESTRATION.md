# Secure backend orchestration — local prototype

## Scope and architecture

Existing NestJS modules remain in place. `AgentModule` contains a deterministic router, a pure parser ported from the existing task grammar, and a guarded route controller. It never invokes tools based on model output. The backend validates structured task data again before preparing and executing a write. Frontend parsing is advisory; authenticated submissions go through `/api/agent/route`. Structured task-panel writes use `/api/tasks/approvals` and the same existing confirmation component.

The existing local memory key mapping is reused as a local identity boundary for tasks, audit, feedback, memory, chat and agent routes. Raw keys stay in runtime UI state and Authorization headers; they are not placed in URLs, task data, approval records or logs. `MEMORY_ACCESS_KEYS_JSON` keeps its historical name for compatibility. Keys must be distinct per owner. Missing configuration fails closed (503); missing/invalid credentials fail closed (401). Health endpoints stay public.

## Migration 008 and preservation

Run `npm --prefix apps/api run migrate` against the existing local database; never reset its volume. The migration is transactionally recorded by the existing runner.

- `task_ownership(task_id,owner_id,version)` is a sidecar. No existing task, feedback or audit row is rewritten, deleted or assigned. Pre-existing tasks have no ownership row and therefore remain quarantined from all user-facing task/audit/feedback APIs. No public claim/transfer endpoint exists.
- `task_approvals` stores a SHA-256 digest of owner, operation, target, normalized data and expected version, not the proposed raw task body. UUID challenges expire after five minutes and record consumption/cancellation.
- The existing audit trigger remains active. For new application task writes it records the trusted owner UUID from transaction-local context. Historical audit rows remain identical.
- This migration creates tables/indexes and replaces the trigger function; it does not scan/rewrite task bodies. PostgreSQL still takes schema locks. Schedule application of future migrations around active writes.

Local verification recorded pre-migration hashes, then confirmed the original **4 tasks, 8 audit rows and 3 feedback rows** remained byte-for-byte equivalent after migration and synthetic tests. Counts describe this workstation's test database, not production.

**Compatibility risk:** anonymous task/chat/audit/feedback calls now fail. Old scripts and n8n HTTP clients require explicit credentials and the new preview/confirmation contract for task writes. No workflow was changed and no automatic confirmation bridge was added. Existing REST task JSON bodies and successful task responses are retained, with an additive `version` field. Old task data is preserved but intentionally inaccessible until an operator reviews ownership mappings. Do not restore an old unauthenticated binary as a rollback; that would re-expose shared data. No destructive down migration is supplied.

## Task API workflow

1. Authenticate with `Authorization: Bearer <local-key>`.
2. `POST /api/tasks/approvals` with `{operation,target_id,data}`. Operations: `task.create`, `task.update`, `task.status`. Creation has a null/omitted target. Updates/status require an owned full UUID. The server validates data, checks current state/version, canonicalizes dates to UTC and returns `{id,expires_at,operation,target_id,version,data,summary,requires_confirmation:true}`.
3. Display the exact server response data and ask for explicit confirmation. The browser does not execute a preview. Cancellation calls `DELETE /api/tasks/approvals/:id` for that owner; a cancelled token cannot execute.
4. After confirmation, send the returned `data` through the original task route and include `X-Nexus-Approval: <id>`:
   - `POST /api/tasks` for creation;
   - `PATCH /api/tasks/:id` for updates;
   - `POST /api/tasks/:id/status` for status changes.
5. The server revalidates and locks the task/ownership rows, consumes the matching approval, writes the task, increments ownership version and records the existing trigger audit in one transaction. Any error rolls all of that back. Replays, concurrent repeated submissions, changed payloads, wrong owner, expired/cancelled tokens and stale versions cannot write.

`GET /api/tasks` keeps the existing bounded filters/order and returns only the caller's tasks. `GET /api/tasks/:id` returns an owned exact match. Foreign and unassigned IDs return 404. Caller-provided owner fields are rejected, and identity headers/query parameters do not grant access. Audit/feedback reads join to trusted ownership; cross-owner feedback creation fails without touching the target.

Date-only ISO dates preserve their documented meaning of midnight UTC. Timestamps require an explicit zone. Invalid calendar dates, hour 24 and zone-free timestamps are rejected before issuing approval. Valid dates are canonicalized before digesting, previewing and writing. Relative today/tomorrow commands still resolve using Asia/Tehran.

## Agent and chat flow

`POST /api/agent/route` accepts only `{text,mode?}`. Supported commands return owner-scoped `task-result`, or `task-preview` with a server approval. Memory commands return `memory-panel` without persisting raw text. Ordinary conversation returns `chat` text, which the frontend sends to the existing authenticated `/api/chat`. Unsupported actions and ambiguous task IDs return Persian guidance. The router has no LLM executor and no model-generated action API.

Authentication does not enable memory retrieval. `/api/chat` only adds memory context with `X-Nexus-Memory: true`. Memory CRUD, source ownership, sensitive exclusion, bounded context and conversation ownership remain as described in `MEMORY_PHASE1.md`. No automatic conversation/memory write was added.

## Tests and local operation

After the migration, start API from `apps/api` using `npm run start:dev` (or the existing built entrypoint) and web using `npm --prefix apps/web run dev`. Enter an existing local key through the memory panel; the same session authenticates tasks and chat. Keep both services bound to loopback.

```powershell
# Run with AI_PROVIDER=mock in the test process; do not change .env.
npm --prefix apps/api test -- --runInBand
npm --prefix apps/api run test:e2e -- --runInBand
node --test apps/web/tests/*.test.mjs
npm --prefix apps/api run build
npm --prefix apps/web run build
```

From `apps/api`, explicitly run `node -r ts-node/register/transpile-only test/agent-postgres.integration.ts`. It refuses non-loopback DB hosts, uses random synthetic owners/keys in process, a real PostgreSQL pool and an ephemeral API with a mocked model, and checks authentication, owner isolation, approvals, version races, cancellation, expiry, duplicate submissions, task audit, feedback, sensitive-memory exclusion and inert action claims. It retains its own synthetic fixtures for inspection and never modifies existing task rows. `test/memory-postgres.integration.ts` remains an additional persistence/isolation regression.

The cached Playwright CLI runs `apps/web/tests/backend-agent.smoke.cjs` against port 5173. All HTTP is synthetic and intercepted. It checks login, authoritative previews, cancellation, duplicate clicks, task command/status/panel flows, separate memory opt-in, inert model text, owner changes and stale cancellation responses. Earlier browser fixtures that assumed anonymous/shared task APIs are superseded by this authenticated contract test; the relevant unit/parser tests remain.

## Remaining limits

This is a local prototype, not production authentication: no account enrollment, roles, per-key capabilities, RLS, encryption at rest, rate limiting or key rotation UI is introduced. A local administrator/DB superuser can access plaintext data. A stolen Bearer key can request and confirm its owner's previews; a server nonce binds execution but is not cryptographic proof of human presence. UI confirmation remains the human interaction boundary. Do not expose these services remotely.

There is no ownership claim/transfer UI or automatic assignment of legacy tasks. Other pre-existing modules such as content ideas are outside this task/memory/chat security boundary and are not made multi-user ready. Task feedback is owner authenticated but not an agent capability; its existing REST workflow is retained. Expired approval cleanup and memory physical retention remain future work. Frontend and backend command grammars may evolve separately; the backend always decides what is valid and executable. No paid service, external AI API, dependency or workflow change is required.
