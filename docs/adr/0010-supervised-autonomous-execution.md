# ADR 0010: Supervised autonomous execution checkpoints

- Status: Proposed
- Date: 2026-11-27
- Decision owner: User

## Context and authorization
The owner authorized Phase 1 implementation with synthetic tools. This ADR remains Proposed;
the authorization does not accept a live browser, external inference, real writes or primary-DB migration.
Reuse ADRs 0002, 0004, 0006, 0008 and Proposed 0009. Extend AgentModule; do not replace routing,
ModelService, Remote Guard, TaskAgentExecutor or MemoryAgentExecutor.

## Decision
Versioned, server-owned tool contracts validate input/output, permission, effect, timeout and
zero cost. Planner proposes typed data, never code/authority. Bounded Plan → Validate → Execute →
Observe → Replan cycles persist checkpoints. Only `synthetic.inspect@1` is enabled in Phase 1.
The fixture planner proves plumbing, NOT goal understanding or model quality. Existing task-list
and memory-context integration seams delegate to their authorized Executors but are disabled.
No write tools, approval issuer, browser, shell, MCP client, n8n or model call is added.

## Persistence and control
Proposed table `agent_runs` stores owner/session, request identity/digest, version, bounded observations,
lease token/expiry, global deadline and phase. PostgreSQL row locks serialize claim/control/checkpoint;
fencing tokens discard late results. A short transaction commits each state transition plus metadata
to existing audit_events. No transaction is held while invoking a tool/planner. Owner advisory lock
serializes creation, idempotency and the maximum five unresolved runs per owner.
Crash before dispatch can be replanned after lease expiry. The committed `execute` checkpoint is the
dispatch commitment boundary: cancellation racing this boundary conservatively means possibly sent.
Crash during/after dispatch becomes unknown,
never automatic retry. A late result cannot overwrite pause/cancel/new lease. Exactly-once external
side effects cannot be guaranteed; future write tools must use existing one-use approvals and reconciliation.

Phase 1 is request-driven: activity panel advances bounded cycles while open. No detached scheduler.
Closing/restarting does not lose a checkpoint; owner explicitly reopens/resumes the run. Reading an expired
`execute` checkpoint reconciles it to durable unknown with metadata audit, without invoking a tool.
Expired global
deadline cannot be extended by resume; unknown cannot be resumed. No auto-restore or replay of approvals.

## Security/privacy and alternatives
Default deny, owner from existing auth guard, separate session UUID and no privilege claims in payloads.
Untrusted goals/tool/model text cannot extend tool permissions. Synthetic goal input must contain no private
data. Goals/checkpoints are operational records, not long-term memory; no automatic memory writes/learning.
Audit contains state/count/version only, no goal, input/output content, secrets or raw errors.
No remote fallback. Real Task/Memory write flows and UI confirmations remain unchanged.
Rejected: unrestricted model code, raw browser agent loops and an independent orchestration framework.

## Migration, operations and rollback
`docs/proposals/012_autonomous_runs.sql` is review-only, outside automatic migrations. Primary DB unchanged.
Missing table returns 503; no RAM fallback or false durability. Review schema/back up primary DB before
separate approval to promote/apply migration. Transactional DDL failure rolls back the new table/indexes;
The draft extends the existing audit entity/action allowlists without removing any old value. DDL requires
an audit-table lock; apply only in an approved maintenance window after validating the actual migration ledger
and backup on an isolated clone. It has not been applied to the primary database.
Stop API consumers and restore only in a separately approved procedure if needed. Additive schema can
remain unused on application rollback; never delete operational/audit data automatically.
Lease 10s, tool max 5s, planner 3s, run 60s, max 8 tool dispatches/16 plans, zero spend. No browser launched.

## Verification
Test synthetic plan/observation, invalid proposals, isolation, duplicate/concurrent dispatch, pause/resume,
cancel, timeout, crash, fencing, idempotency, atomic audit and absent-schema behavior. PostgreSQL tests only
in independently provisioned disposable containers, never use DATABASE_URL or dotenv. UI checks use synthetic
HTTP responses, not authenticated customer records. Research Agent requires approved migration, stronger
planner benchmark, reviewed search contracts/egress/SSRF/injection policy, isolated browser and separate consent.
