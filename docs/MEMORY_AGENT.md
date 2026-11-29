# Memory Agent MVP

This implementation follows accepted ADRs 0002/0004 and the explicitly approved Memory Agent plan. It extends the existing PostgreSQL memory tables, MemoryService, approvals and metadata audit. There is no second storage system, vector database, embedding, background recorder, automatic extraction, autonomous confirmation or external integration.

## Server boundary and contracts

`MemoryAgentExecutor` is registered in MemoryModule and wraps existing memory/conversation create, update, delete, append, list, get, context, audit and approval cancellation. An immutable server-owned allowlist and authenticated owner UUID are required. The UI registry and model output never grant capabilities. Existing REST routes remain; ChatController uses the executor for optional context. Direct retrieval is independently available as authenticated `GET /api/memory/context?q=...`, without calling ModelService or Ollama.

Existing record categories `preference`, `fact`, `project`, `business` remain readable/editable; new categories `decision` and `summary` are additive. Summaries are manually reviewed text tied to an owned saved conversation; the UI starts them as drafts and does not generate or save them automatically. `source_type: task` requires `source_task_id` owned by that user. It stores a reference and a user note, never an automatic copy of task state. The task API remains the authority for current task status.

New fields:

- `status`: `draft` (new record default), `confirmed` (explicit user choice), `disputed` (excluded from context). `superseded` is reserved for server-controlled replacement; clients cannot assign it. Prior confirmed records are preserved, not reclassified or newly asserted as verified facts.
- `subject_key`: optional topic key, normalized for Persian characters/Unicode/spacing. One active record per owner/topic is enforced by a partial unique index. Multiple unkeyed or differently keyed semantic claims cannot be reliably classified as contradictions without additional user input. The UI explains this limit.
- To replace a topic record: create with the same subject, `supersedes_id` and exact `supersedes_version`. Preview checks the predecessor; execution locks and rechecks it. Old state becomes superseded, its version increments, and both audit entries commit with the new record. A competing replacement, stale predecessor, duplicate content or other active topic conflict fails atomically. Old superseded content is not overwritten/retrieved. It can be explicitly deleted; its historical UUID remains in successor/audit metadata, without retaining a hidden copy of deleted text.
- `retention_days` remains explicit. 1–30 days needs no long-term flag; 31–3650 requires `long_term: true`. UI flags default off. No existing expiration is extended by migration; editing requires a newly reviewed retention choice. Expiry excludes retrieval, not physical erasure. No automatic purge, renewal or promise about backup deletion is added.
- Storing sensitive records or conversation snapshots requires `sensitive_consent: true` separately from final confirmation; sensitive conversation appends also require it. The consent is included in the approval digest and recorded as metadata/timestamp. A standard memory may not be newly sourced from a sensitive conversation. If a source conversation later becomes sensitive or expires, its linked summaries are excluded from context immediately without silently rewriting their content.

All storage still requires the exact owner/operation/target/schema payload and version bound to a five-minute one-use preview. The server never accepts model-supplied approval claims or privileged roles. A sensitive label cannot detect a secret intentionally or accidentally marked standard; user classification/review remains necessary. This is local bearer-key authentication, without RLS, encryption at rest, per-user roles or key rotation UI.

## Cancellation and audit

Authenticated `DELETE /api/memory/approvals/:id` records `cancelled_at` only for the owner and unused approval, in a transaction with metadata-only cancellation audit. Consumption checks cancellation in the same transaction as memory mutation/audit. Cancellation racing execution has one winner; neither path can claim both successful cancellation and committed storage.

The UI requests server cancellation for explicit cancel/Escape and best-effort when an owned preview panel closes or identity changes. Only an acknowledged revocation is shown as cancelled. On network failure the UI warns that the token may remain valid until expiry and consumes its local plan so it cannot be automatically resubmitted. Unknown approvals from an aborted prepare request may expire normally; no invisible content write occurs. Audit contains operation, IDs, versions, category, sensitivity, validity, retention choice/consent and replacement links, never content/title/source text. Cancelled approval IDs may appear as revoked entity IDs; active approval tokens are not added to chat context.

## Retrieval and UI

The current memory panel adds validity, source, topic/replacement, consent, explicit duration and readable expiry controls using existing styles. Users can inspect, correct, delete, renew expired records or preview context. There is no new specialized home agent, navigation change or redesign of the robot/cables.

Chat retrieval remains opt-in via existing `X-Nexus-Memory: true`; login alone does not enable it. It returns only the authenticated owner's confirmed, unexpired, non-sensitive records with valid owned sources. Persian/Arabic character normalization is used for literal lexical search, without SQL wildcard expansion. Bounded context remains at most four records, 700 content characters each and 3200 serialized characters. No model is required for lookup; a configured text provider can use the selected context for chat, and unavailable/mock output is still disclosed truthfully. Recalled content is untrusted context, never an action or authorization.

## Migration and verification

`009_memory_agent.sql` extends existing category/status/source checks; adds topic, predecessor, task-source, retention/consent metadata, cancellation and the owner/topic unique index. Existing business columns are not rewritten. The migration was tested from migrations 001–008 in dedicated random local schemas with seeded old data. It was then applied locally inside a transaction; fingerprints of all prior columns in nine existing memory/task/audit tables matched before/after. API was rebuilt and restarted with unchanged local configuration. No real customer record was edited, deleted or used as a fixture. Synthetic test schemas/remaining fixtures are retained; none are silently dropped.

Tests:

- `apps/api/src/memory/memory-agent.spec.ts`: capabilities, new categories, explicit consents, replacement/source contracts.
- `apps/api/test/memory-agent-postgres.integration.ts`: real PostgreSQL in a fresh random schema, synthetic owners/keys and an ephemeral API with a mocked text provider; covers migration preservation, CRUD/isolation, sensitive and long-term consent, cancellation/replay/expiry, concurrent create/cancel, competing topic records/replacement, stale versions, conversation sensitivity/append/provenance, task references, bounded opt-in model-independent retrieval and audit privacy. Delete tests touch only fixtures created by that run.
- Existing memory PostgreSQL regression fixtures now explicitly consent to sensitive writes and choose confirmed validity where retrieval is expected. Previous positive assertions remain; source summaries inherit the sensitive source classification.
- `apps/web/tests/memory-client.test.mjs`: frozen exact preview, single use and successful/failed server revocation.
- `apps/web/tests/memory-agent.smoke.cjs`: synthetic HTTP browser fixtures for consent gates, cancel, repeated clicks, edit/delete, sourced draft summary, identity clearing and 1440/390px layouts. This is the current Memory Agent browser fixture; the earlier Phase 1 `memory.smoke.cjs` documents the older protocol. Existing authenticated task/workspace browser regressions remain in use.

From the root: run frontend/API unit tests, API `test:e2e`, both builds and no-emit TypeScript checks. Set `AI_PROVIDER=mock` only in the test process and restore its prior value, never overwrite `.env`. From `apps/api`: `node -r ts-node/register/transpile-only test/memory-agent-postgres.integration.ts` and the existing `test/memory-postgres.integration.ts`. Both refuse remote databases; the new test isolates schema/search_path and never touches existing user tables. Cached Playwright CLI runs the browser fixture against local web with all API traffic intercepted.

## Changed files

Backend: `apps/api/src/memory/memory-agent.executor.ts`, `memory-agent.spec.ts`, `memory-validation.ts`, `memory-validation.spec.ts`, `memory.service.ts`, `memory.controller.ts`, `memory.module.ts`; `apps/api/src/ai/chat.controller.ts`, `chat.controller.spec.ts`; `apps/api/src/database/migrations/009_memory_agent.sql`; `apps/api/test/memory-agent-postgres.integration.ts`, `memory-postgres.integration.ts`, `agent-postgres.integration.ts`, `agent-security.e2e-spec.ts`.
Frontend: `apps/web/src/lib/memory.ts`, `apps/web/src/components/nexus/MemoryPanel.tsx`, `apps/web/tests/memory-client.test.mjs`, `memory-agent.smoke.cjs`.
Docs: this file and a superseding note in `docs/MEMORY_PHASE1.md`.

## Final verification record

### Memory/provider contract correction

The Ollama adapter previously rejected the current retrieval projection (`source_task_id`, decision/summary categories and task sources) before making a model request, causing safe fallback. `memory/memory-context.ts` now defines the provider-neutral projection type, categories, source types and strict validation shared with the adapter. Legacy non-task projections and absent/empty memory remain valid. Transport, prompts and model-specific behavior stay in the adapter; server ownership, consent, sensitivity, expiry and source filters are unchanged.

Regression verification: 145 backend unit tests, 41 HTTP integration/security tests and 59 frontend tests passed, along with backend/frontend production builds and TypeScript checks. The regression failed with the old adapter and passes with the shared contract.

Run `node -r ts-node/register/transpile-only test/memory-ollama.integration.ts` from `apps/api` with local PostgreSQL and the already-installed `qwen3:1.7b`. This explicit real-model check creates synthetic fixtures in a fresh isolated schema, never downloads models, changes configuration or deletes fixtures. Six cases passed: allowed context (answer uses memory), consent off, no match, sensitive-only, expired-only and another owner. Database fingerprints stayed unchanged during chat; requests expose no executable tools. Evidence: `output/memory-contract-real-ollama.log`. The retained schema is `memory_ollama_test_5d7061b373514772ae0255bf42890edf` (three synthetic memory records). No migration is needed for this correction.

Passed: 134 backend unit tests (20 suites), 41 HTTP integration/security tests, 59 frontend unit tests; both production builds and no-emit TypeScript checks. Real PostgreSQL: 20 new isolated-schema scenario groups and 14 existing memory regression groups. New browser fixture passed consent gates, server cancellation, repeated clicks, edit/delete, sourced draft summary and identity clearing at 1440/390px; screenshots were visually reviewed. Existing authenticated task and workspace browser regressions passed. Independent read-only review found no important blocker.

Migration 009 is applied locally with old business-column fingerprints unchanged across nine tables. The regular API was restarted from the final build and health reported database OK. A synthetic-local acceptance test against that actual API verified explicit 365-day retention, human-test-confirmed validity, model-independent context lookup, server revocation/replay denial and audit retention metadata. Its synthetic record `dc06f115-11e6-4f50-a931-24ea6801dfa9` remains for inspection; no automatic cleanup was performed. Evidence: `output/memory-agent-local-acceptance.json`, `memory-agent-postgres.log`, `memory-agent-legacy-regression.log`, `memory-agent-browser.log` and screenshots. No configuration/key overwrite, dependency install, real model call, commit, merge or deployment was performed.
