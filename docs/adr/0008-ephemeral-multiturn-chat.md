# ADR 0008: Bounded ephemeral multi-turn conversation

- Status: Proposed
- Date: 2026-11-21
- Decision owner: User

## Context and problem
The current UI supplies six messages to text-only chat. Task/Memory Executors and
the deterministic router already enforce domain authorization. A conversational
context must not become an alternative permission or persistence system.

## Proposed decision and bounded implementation authorization
Extend ChatController with a process-local Context Manager, not a new service or
agent framework. The owner explicitly authorized this limited Phase A experiment
in the current request, while requiring this ADR to remain Proposed. This is not
acceptance of remote activation, autonomous tools, or permanent history storage.

- Each random UUID conversation is bound to the authenticated server owner.
- At most 24 retained messages, 100 sessions globally, 4 per owner, 30 minute idle
  lifetime. Capacity pressure never evicts busy sessions; expiry/disposal aborts
  them. Concurrent requests receive 409.
- Bound serialized model context conservatively by UTF-8 byte count (6000 bytes,
  also an upper-bound token estimate, not the model's exact tokenizer). Trim whole
  oldest turns; include current message and optional authorized memory in budget.
  Reserve separate model context capacity for system prompt and output.
- Only successful non-mock, non-cancelled turns enter server conversation context.
  Do not silently truncate a stored answer: if too long, exclude that whole turn
  and disclose context loss. Model failure does not fabricate conversation history.
- Explicit New Topic starts a new conversation; natural topic changes are handled
  by the model as conversation, never by guessing an operational target. Cross-topic
  and ambiguous references require clarification when not supported by context.
- Memory opt-in changes invalidate prior conversational context to avoid carrying
  previously retrieved memory into a newly opted-out request.
- History expires on process restart; UI discloses loss. Best-effort authenticated
  disposal clears temporary context at logout/new conversation. No content logs.
- Existing legacy chat body/history remains supported; session mode uses server
  history. Client history can seed a new session only, remains untrusted text,
  and cannot grant authority. Existing sessions reject injected history.

## Security, privacy and persistence
ADRs 0002/0004 remain authoritative. No automatic database writes, summaries,
embeddings, durable memory, tool invocation or approval inference. Optional memory
is retrieved only through MemoryAgentExecutor with existing consent/ownership/
expiry/sensitivity checks. Responses and history are data, not execution authority.
The deterministic operational router and all Executor approval paths are unchanged.
Remote providers stay disabled; no remote fallback or external transport is added.

## Alternatives and consequences
Client-only history lacks authoritative bounds/isolation; database-first history
would require a retention/consent change. RAM is the smallest experiment, but is
not durable, multi-process shared storage or a long-running agent runtime. Explicit
topic reset is predictable; semantic automatic segmentation is deferred.

## Operations, cost, migration and rollback
No migration, dependency, new configuration, download or paid service. Extend the
existing Ollama request with bounded context/output. Remove session-mode use to
roll back to legacy chat; temporary context is lost safely on restart. Core robot,
navigation, task/memory/planner and write confirmations remain available.

## Verification and follow-up
TDD: owner/session isolation, bounds, expiry, capacity, concurrency, cancellation,
late completion, failed/model output, reset, memory opt-in change and no persistence.
Run existing HTTP/security, frontend, TypeScript/build and synthetic browser flows.
Prepare 40 Persian human-review scenarios; software PASS is not language-quality
PASS. Measure real local provider latency and process RAM with synthetic prompts.
Phase B web research requires separate approval and egress/security review.

## Scoped execution record — 2026-11-24
The owner authorized bounded Phase A implementation while retaining Proposed status. This is not ADR acceptance. Existing draft and tests are preserved. No migration, durable history, remote activation or operational permission change is authorized.

