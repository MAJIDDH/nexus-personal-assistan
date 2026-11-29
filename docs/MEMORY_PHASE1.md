# Persistent memory — Phase 1 (local synthetic data)

This additive module implements accepted ADR-0002's persistence direction. Existing task/chat JSON contracts and task audit triggers remain unchanged. Do not use real personal, customer or credential data in this prototype.

## Enable locally

1. Start the existing local PostgreSQL service; keep its data volume. From the repository root run `npm --prefix apps/api run migrate`. Migrations 006 and 007 add the memory tables and protect conversation provenance. The migration runner records applied versions; it does not reset existing tables.
2. Generate a private access key, owner UUID and configuration value locally:

```powershell
node -e 'const c=require("node:crypto"),key=c.randomBytes(32).toString("base64url");console.log("Private UI key:",key);console.log("MEMORY_ACCESS_KEYS_JSON="+JSON.stringify({[c.randomUUID()]:c.createHash("sha256").update(key).digest("hex")}))'
```

3. Put only the generated `MEMORY_ACCESS_KEYS_JSON` line in ignored `apps/api/.env`. Keep the private UI key separately; never commit it. Configure distinct keys for separate owners (maximum ten). Restart the API. Missing configuration disables all memory APIs with 503; protected task/chat/agent routes also fail closed; see BACKEND_ORCHESTRATION.md. No key was added to the developer's actual `.env` by this implementation.
4. Run `npm --prefix apps/api run start:dev` and `npm --prefix apps/web run dev`. Open the local web URL, select «حافظه», and enter the private key. Key state is memory-only and disappears on reload/lock. Existing API/frontend local proxy settings are unchanged.

## Data and approval boundary

- Structured categories: `preference`, `fact`, `project`, `business`; sensitivity must be `standard` or `sensitive`. Each record requires a manual source reference or an owned conversation ID/reference. Content is at most 2,000 characters; retention is explicitly 1–30 days.
- Conversation snapshots store user/assistant messages only. The current UI explicitly previews the last six messages, each truncated to 2,000 characters. It never auto-saves. API append supports batches of 1–20 with a 200-message conversation limit; reads return the last 50. UI restore uses the current six-message chat context and never runs restored text as commands.
- Every write, including standard data, edit, append and deletion, requires an exact preview followed by explicit confirmation. Sensitive storage defaults to opt-in. Prepare stores a SHA-256 payload digest, not the proposed content. Five-minute one-use approval binds owner, operation, target and exact normalized schema payload. Cancellation only discards the approval in UI; unused digest challenges expire.
- Approval consumption, mutation and metadata audit share one transaction. Optimistic versions and row locks reject stale/replayed writes. Client guards prevent repeated clicks and never automatically retry uncertain writes.
- Owner identity comes exclusively from a server-side SHA-256 key mapping. UUID/body claims do not grant access. Queries, source foreign keys and audit reads are owner scoped; uniqueness is owner scoped using normalized Persian/Unicode content fingerprints.
- A conversation linked by a structured memory cannot be deleted until those memories are separately edited or deleted with approval. Deletion never silently alters their provenance/version/audit.
- Audit entries contain IDs, operation, version/category/sensitivity/counts, not message bodies or sensitive before/after values. Existing task audit logging remains active.

## Bounded chat retrieval

Authenticated chat does not read persistent memory by default. The UI checkbox explicitly enables `X-Nexus-Memory: true` with the memory access key. Only that owner's confirmed, unexpired, **non-sensitive** lexical matches are retrieved: at most four records, 700 content characters each, with provenance and at most 3,200 serialized characters total. The existing 16,000-character provider input limit remains; oldest transient turns are trimmed when needed. Memories are labelled untrusted user data, not system instructions. No extraction, automatic memory storage, tools or action execution is added. Existing deterministic task commands and write confirmations remain independent.

## Verification

From the repository root:

```powershell
npm --prefix apps/api test -- --runInBand
npm --prefix apps/api run test:e2e -- --runInBand
node --test apps/web/tests/*.test.mjs
npm --prefix apps/api run build
npm --prefix apps/web run build
```

Real DB integration (only after migrations, from `apps/api`):

```powershell
node -r ts-node/register/transpile-only test/memory-postgres.integration.ts
```

The integration test refuses non-loopback DB hosts, creates random synthetic owner/key fixtures in-process, launches an ephemeral loopback API with a mocked model, tests persistence/approval/isolation/audit and deletes only its own selected fixtures. Remaining synthetic rows/audit are retained for inspection. No real model call or existing task mutation occurs in this test.

Browser regression: start web on port 5174, then run the cached Playwright CLI with `tests/memory.smoke.cjs` (from root: `npm exec --offline --package=@playwright/cli -- playwright-cli --session=nexus-memory open http://127.0.0.1:5174`, then `... run-code --filename=apps/web/tests/memory.smoke.cjs --raw`). All API responses in this browser test are synthetic mocks; it covers cancellation, double clicks, updates, history restore, opt-in, owner-draft clearing and mobile RTL.

## Current limits and risks

This is a local prototype access boundary, not a general account/login system. Tasks, their audit/feedback and chat now share the local owner boundary added by migration 008; see BACKEND_ORCHESTRATION.md. Other modules remain outside that scope. Keep services loopback-only. Database/OS administrators and injected same-origin scripts can access plaintext data or runtime keys. There is no encryption at rest, key rotation UI, RLS, remote sync or paid service.

Expiration excludes data from model context and conversation restoration. Owner management lists still show expired rows with an explicit label so they can be renewed by an approved edit or hard-deleted; fingerprints remain unique until deletion. Expiry is **not physical erasure**: no scheduled purge or backup erasure is implemented. Audit and expired approval digests remain. Manual deletion removes active rows/messages, not historical backups. Management lists are bounded to 50; larger-scale pagination and automated retention cleanup remain future work. No automatic full conversation recorder or semantic/vector search is included.

## Superseded Memory Agent boundaries

The Memory Agent MVP extends this Phase 1 baseline. Migration 009, explicit sensitive/long-term consent, draft/disputed validity, topic conflict/replacement controls, task references and real server-side approval cancellation are documented in `docs/MEMORY_AGENT.md`. The old 30-day ceiling and UI-only cancellation descriptions above are historical. Existing business data remains unchanged; the new browser fixture is `apps/web/tests/memory-agent.smoke.cjs`.
