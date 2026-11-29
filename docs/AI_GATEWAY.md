# AI Gateway MVP and local recovery operations

## Scope and architecture
ModelService remains the text-only gateway in the existing NestJS modular monolith (ADRs 0001–0004 and 0006). No new service, framework, dependency, secret or remote transport is introduced. The Remote Access Guard adds the reviewed additive migration 010. The HTTP chat request/response and existing local/mock defaults remain compatible.

`model-registry.ts` is an immutable server allowlist. `AI_MODEL` optionally selects `mock/default` or `ollama/qwen3:1.7b`, consistent with existing `AI_PROVIDER`. Unknown/disabled/mismatched selections fail safely. OpenAI, Anthropic and Gemini are disabled placeholders with no selected vendor model, transport or credentials. ModelService additionally requires the server Remote Access Guard for any future enabled remote adapter. Config changes cannot activate remote calls.

## Contract v1
The existing `{task,input}` / `{provider,task,output}` contract remains compatible. Gateway adapter options supply contractVersion=1, selected model, maximum output characters and AbortSignal. Optional options fields permit legacy direct local/mock callers; Ollama rejects explicitly unsupported versions/models before transport. The registry pins the one supported version/model. A future breaking version requires a deliberate adapter/registry update, not negotiation with model output.

The only model capability is text generation. Response projection discards action, approval and unknown fields. Gateway has no Executor dependencies. Deterministic routing, ownership, one-use approval binding, cancellation and audit remain in existing server services. Chat body validation rejects client-provided memory/consent/model/approval fields. Memory enters chat through authenticated, opted-in server retrieval only; existing sensitivity/expiry/ownership/source filters and bounds remain unchanged. Stored consent is not permission for remote disclosure. Remote memory is disabled; separate authenticated, owner/provider/purpose-scoped consent and server policy are prerequisites for future activation.

## Deadlines, errors and fallback
The gateway default is 30 seconds with an AbortController and a hard Promise deadline even for an adapter ignoring abort. Configured deadlines are clamped to 100–30000ms; caller cancellation aborts transport and releases timers. There are no automatic retries or local-to-remote fallbacks. Standard errors: unavailable, timeout, cancelled, error, invalid_response, authentication, rate_limited, budget_exceeded and policy_denied. Error details and secrets are not returned. Ollama malformed JSON/envelopes normalize to invalid_response. Existing chat shows explicit timeout/fallback/mock states and never presents mock text as real AI output.

## Remote budget controls — no paid activation

The PostgreSQL reservation/consent/audit implementation is described below. Production providers remain disabled and all per-owner/provider default request and monetary limits are zero. Remote activation still requires separate approval, supported-region/payment/data-policy verification, reviewed pricing/token ceilings, separate data-transfer consent and an authorized limits change. No paid usage is enabled. Budget reservations survive unknown outcomes and period changes; evidence-based settlement separates calculated cost from confirmed invoices. There is no automatic remote retry or cross-owner response cache.

## Restore hazards — observed in isolated synthetic verification
A backup is a historical snapshot. The isolated Backup/Restore test reproduced both:
- A memory deleted after backup reappears in the restored snapshot.
- An approval cancelled after backup returns to its earlier pending state; while unexpired, a matching owner/payload can execute it. Used/cancelled/expired approvals already recorded in the snapshot remain rejected.

Therefore restoring data alone is not sufficient to resume writes safely. Before any operational restore, separately approve a policy for revoking snapshot approvals, reconciling later deletions/cancellations from an independently retained record, and retention of backup copies. This document records the risk; it does not apply a new invalidation/deletion policy or perform a restore. Snapshot evidence: `output/backup-restore-7c2e166ff84740df98c9ec51fac8e0ff.json`. The two containers, two volumes and dedicated network were ownership-checked and removed. Synthetic archives remain local. This was not a production recovery or off-device backup test.

## Verification
Run `npm --prefix apps/api test -- --runInBand`, `npm --prefix apps/api run test:e2e -- --runInBand`, `npm --prefix apps/api run build` and frontend tests/build. Use AI_PROVIDER=mock only in the test process, restoring the prior process environment afterward. Tests use mocked providers/databases and make no real database writes or external API calls. Registry, local transport, memory context and Executor regressions remain covered by existing suites plus `gateway.spec.ts`.

## Remote Access Guard — local implementation, external providers still disabled

Migration `010_remote_access_guard.sql` adds consent, per-owner/provider limits, reservations and metadata-only audit. The existing `ModelService` calls this boundary before any permitted remote adapter invocation. All production OpenAI/Anthropic/Gemini entries remain disabled, without transports, credentials or selected vendor models. Default request/money limits are zero. The optional Nest registry injection is a test seam; there is no client/config endpoint to enable vendors, set prices or raise limits. Existing Ollama/mock chat requires no ledger queries and its HTTP contract/UI remain unchanged.

### Consent and preflight

Consent is authenticated by the existing local identity guard, bound to owner, provider, the `message`/`history`/`memory` data scopes and `remote-v1`, expires after 30 days and is explicitly revocable. Grant requires `confirmed: true`; memory-storage consent alone is insufficient. Chat envelope validation is shared with the Ollama adapter and rejects unknown fields, malformed history/memory, system/tool roles and oversized projections. Data classification remains a trusted server responsibility: remote execution context is an internal argument, never accepted from the chat body or model. Existing owner/sensitivity/expiry/source memory retrieval is unchanged. Production model registrations still disallow remote memory, even if a future-use consent record exists.

The policy service receives registry-owned pricing and input/output token ceilings, not a caller quote. Missing/invalid bounds or pricing deny the request. Prices use integer micro-USD per million tokens; the maximum reservation is rounded up from both token ceilings. Input UTF-8 bytes plus task bytes and a registry-owned prompt allowance must fit the input ceiling. Any future real adapter must enforce these token ceilings including its full serialized prompt; its bound and price schedule need review before activation. Synthetic schedules are used only in tests.

### Atomic accounting and uncertainty

A PostgreSQL owner/provider limit-row lock serializes admission. Consent and request identity are checked in the same transaction as reservation/audit. Daily and monthly request/micro-USD limits are checked separately. Periods use Asia/Tehran. All `reserved` and `unknown` obligations, including older periods, count in both current limits; settled items count at settlement time using confirmed invoice amount, else evidenced calculated cost. Limits are rechecked at dispatch. There is no automatic retry.

The unique owner/provider/request UUID and a server-computed canonical payload/policy/model/pricing/consent digest prevent duplicate admission. An existing matching request never sends or reserves again and returns a safe policy-denied fallback rather than replaying model text. Changed payload/context is rejected. Prompt text is never persisted; the payload digest is not exposed by management listings or audit.

State transitions:
- `reserved` means no dispatch marker exists. Explicit release or cancellation before dispatch can atomically mark `released`; a competing worker can no longer dispatch it.
- `unknown` is committed **before** invoking the adapter. This records conservative transmission uncertainty; the final consent/transport-start linearization point is documented below. A crash between this marker and the network remains conservatively unknown.
- Timeout, cancellation, transport failure, missing/invalid usage, restart or lost commit acknowledgement never automatically free a potentially dispatched reservation. A surviving process may best-effort record the outcome; failed finalization still leaves the durable unknown liability.
- Usage is projected to token counts only. Valid usage produces a calculated cost, not an invoice or automatic settlement. Outcome recording is one-use, so duplicate/late completion cannot overwrite it.
- Only an explicit authenticated owner management action with evidence SHA-256 and a reason can settle unknown. `invoice_confirmed` requires a confirmed invoice amount; `provider_no_charge` requires zero; `provider_usage_confirmed` requires valid calculated usage and leaves the invoice amount null. Reserved, calculated and billed amounts stay separate. Actual invoice amounts above the reservation are recorded truthfully and can block further admission. Conflicting concurrent settlements have one winner.

Evidence is a local human attestation/reference digest: this MVP does **not** independently verify invoices or retrieve vendor evidence. There is no separate administrator role in the existing local auth model; an authenticated owner manages only their own ledger. Reasons are controlled codes, not free-text notes that could expose sensitive content. Do not paste documents, keys, message text or memory into management bodies. The immutable audit contains IDs, scopes, policy/pricing versions, amounts, token counts, standard error codes, evidence digest and reason only.

### Owner-scoped management APIs

All paths below are under `/api/ai/remote`, protected by existing bearer authentication:
- `GET /consents`, `POST /consents` (`provider`, `scopes`, `policy_version`, `confirmed: true`), `DELETE /consents/:id`.
- `GET /reservations?state=unknown&offset=0` (100 rows per page), `GET /audit-events` (latest 100).
- `POST /reservations/:id/release` with `confirmed: true`; only definitely undispatched reservations qualify.
- `POST /reservations/:id/settle` with `confirmed: true`, `evidence_sha256`, `reason` and the appropriate optional `billed_micro_usd` described above.

Consent/audit lists return the latest 100 rows; reservation pagination exposes older unknown liabilities. No management API raises budgets, changes the registry, executes tasks or sends remote prompts. Existing UI is preserved; no new management screen is claimed.

### Migration, tests and recovery limits

010 is additive and tested against a seeded 001–009 isolated PostgreSQL instance; original synthetic task data is unchanged. It is **not applied to the regular local database** by these tests. Do not activate new management routes against an unmigrated database; applying the reviewed migration to an intended database is a separate operational action. Unit tests do not need a live database. Explicit PostgreSQL verification: from `apps/api`, run `node -r ts-node/register/transpile-only test/remote-access-postgres.integration.ts`. It uses the already-installed postgres:16-alpine image, new random credentials and dedicated volume/network, never reads dotenv/primary database settings, never downloads an image and uses only fake adapters. It proves concurrent admission/idempotency/settlement, cap enforcement, expiry/revocation, real worker termination after committed dispatch, uncertainty retention, audit privacy and owner-isolated HTTP management. Owned disposable resources are checked and removed on completion.

Restore risk remains: a snapshot can resurrect revoked consent, old request identities or already-settled liabilities and omit later requests/deletions. Safe operational restore requires an independently approved reconciliation/invalidation procedure before remote writes resume. This implementation neither restores data nor invents a new restore policy.

### Guard verification record

Passed: 172 backend unit tests (22 suites), 41 HTTP integration/security tests, 59 frontend tests, API/web TypeScript and production builds. The explicit isolated PostgreSQL test passed 22 scenario groups, including actual worker process termination and transactional concurrency cases. The initial boundary regression tests failed before implementation; malformed scope and duplicate-outcome defects were separately reproduced and corrected. Final read-only review found no remaining important issue. Evidence: `output/remote-guard-unit-final.log`, `remote-guard-e2e-final.log`, `remote-guard-postgres-final.log`, `remote-guard-web.log`, and build logs. No owned test containers/volumes/networks remained after cleanup. Migration 010 remains pending on the regular local database; no real provider call, main-database write, configuration/key change, new dependency, commit, merge or deployment occurred.
### Consent-lock and global-deadline correction

The confirmed expiry race was caused by evaluating `expires_at > clock_timestamp()` in the same SELECT that could subsequently wait at LockRows. The guard now acquires the consent row lock first and evaluates the database clock in a separate statement afterward. Dispatch revalidates owner/provider/policy/scopes, revocation, budget and expiry, including after potentially blocked audit work.

ModelService starts one monotonic deadline at method entry, before reserve, and races the entire preflight/provider path against it and caller cancellation. The same AbortSignal/deadline is passed to guard operations. Transaction-local statement timeouts bound individual PostgreSQL queries by remaining time; execution is checked before and after waits. They do not change persistent configuration. A late reserve or dispatch acknowledgement cannot start transport after timeout/cancellation. Provider abort is propagated even if a PostgreSQL timeout is observed before the JS timer callback runs.

A private, in-process one-use permit binds the winning dispatch acknowledgement to its owner/reservation and conservative consent expiry. Just before starting transport, invokeAuthorized re-locks/revalidates existing authorization and budget and starts the provider callback synchronously while holding the consent lock. It wraps the provider Promise as data and releases the transaction without waiting for generation. Thus revocation completed before that start prevents invocation, including revocation between initial dispatch commit and its delayed acknowledgement. Once transport starts, later revocation cannot undo potential transmission.

Only an unconsumed winning permit proves that a committed dispatch marker never reached provider invocation. That path may release its reservation, clear the marker in the current row and record the previous marker plus `dispatchPrevented` in audit. Public management cannot forge this permit or release unknown requests. A consumed/lost permit, lost acknowledgement, process crash or any potentially invoked request remains unknown and financially held. Cleanup is best-effort and can finish after the prompt timeout response; unavailable PostgreSQL retains the obligation for evidenced management rather than freeing it unsafely. There is no retry. No new migration is required; migration 010 and existing data/configuration are unchanged.

Controlled tests observe PostgreSQL blocking PIDs before progressing, wait for database-clock expiry rather than assuming a sleep duration, and use fake-timer/deferred barriers for late work. They cover reserve/dispatch expiry, queued revoke, timeout/cancellation while reserve/dispatch/final invocation gates are blocked, delayed commit acknowledgement, post-commit revocation and one-use permits. Existing real worker-termination and unknown/idempotency/budget/ownership/audit tests remain in the isolated runner. No live Ollama or external provider call is used for this correction; existing mocked Ollama, Memory and Task regressions are retained.

Verification of this correction: 174 backend unit tests (22 suites), 41 HTTP integration/security tests, 59 frontend tests, both TypeScript checks and production builds passed. The isolated PostgreSQL runner passed 35 scenario groups, including the two original reproductions and the post-commit revocation regression. The new unit tests were observed failing before the fix; the post-commit revoke test likewise failed before the final gate was added. Read-only review found no remaining critical issue. Evidence: `output/remote-deadline-red.log`, `remote-deadline-revoke-red.log`, `remote-deadline-unit-final.log`, `remote-deadline-e2e-final.log`, `remote-deadline-postgres-final.log`, `remote-deadline-api-build.log`, and frontend logs. Test-owned containers, volumes and networks were removed after ownership verification. The regular database was not migrated or modified.


## Intelligent Core limited implementation — 2026-11-24

See [implementation and activation runbook](AI_GATEWAY_IMPLEMENTATION_FA.md) for provider-keyed adapters, free quota migration 011, recipient-bound consent, synthetic HTTP/PostgreSQL checks and remaining activation gates. All remote models stay disabled; migration 011 has not been applied to the primary database. ADR 0009 remains Proposed.
