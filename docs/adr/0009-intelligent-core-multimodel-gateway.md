# ADR 0009: Intelligent Core multi-model gateway

- Status: Proposed
- Date: 2026-11-24
- Decision owner: User

## Context and problem

The owner has redirected NEXUS toward one conversational identity, multi-model selection and future Fast/Deep/Council modes. Phase A provides bounded ephemeral context but the local 1.7B model has unresolved language-quality/latency limitations. Existing ModelService and Remote Guard are reusable; their current adapter selection, closed provider IDs and positive-only monetary reservations do not support a genuine zero-price multi-provider experiment.

## Proposed decision

Extend ModelService inside the modular monolith. Separate transport/provider identity, model family/revision, upstream recipient and capabilities in a server-owned registry. Reuse Remote Guard for all remote calls, including free inference; add atomic quota admission without fictitious positive prices. Preserve the existing text contract, ownership, consent, deadlines, unknown/idempotency behavior and independent Executor approvals. API is the model boundary; MCP is a future tool transport behind application policy.

Implement only a separately authorized Fast-mode synthetic benchmark first. Deep and Council are designs, not enabled capabilities. Council cannot create consensus-based execution authority. The UI may later offer one conversational entry point; deterministic domain services remain available and authoritative. Feedback and learning do not automatically mutate long-term memory, policies or model weights.

## Approval boundary

The product direction is recorded from the owner's request. This ADR does not authorize implementation, remote registration, API calls, secrets, new quotas, database migration, changing earlier consent, paid services or tool activation. Owner approval is required for the next implementation batch. The need for an additive migration must be reviewed explicitly; never rewrite migration 010 or its historical financial records. All remote defaults remain disabled/zero now.

## Security and operating consequences

Model output remains untrusted text or a proposal. Sender identity and provider/upstream/scopes/policy consent come from server authority. Free API does not remove privacy, quota or cancellation controls. Regional eligibility, account conditions, changing prices, training policies and free capacity are activation gates. No proof of permitted access for this owner from Iran was established by the current research; no workaround is authorized.

Zero-price quota and trial-credit accounting must be distinguished from metered liabilities. Potentially dispatched calls retain uncertain usage conservatively; no automatic retry or route change expands disclosure. Unlisted endpoints, upstreams, plugins and billable tools are denied. API keys stay outside UI/logs. Benchmarks use synthetic data only.

## Alternatives and rollback

Rejected for the proposed first batch: replacement gateway service, agent framework, public deployment, automatic paid fallback, arbitrary model URLs or a full Council runtime. Roll back future adapters through registry disablement; retain immutable audit/liabilities and previous APIs. No migration or rollback is executed by this document.

## Verification and references

Before activation: Fake Provider and isolated PostgreSQL tests for quotas/concurrency/idempotency/cost/consent/timeout/unknown, then owner-approved synthetic model trials and blind Persian review. Software PASS and model-quality PASS remain distinct.

- [Detailed roadmap](../INTELLIGENT_CORE_ROADMAP_FA.md)
- [Official-source provider comparison](../research/AI_API_OPTIONS_2026-11-24_FA.md)
- [Benchmark protocol](../benchmarks/INTELLIGENT_CORE_FA_V1.md)
- Existing ADRs 0001–0008, AI_GATEWAY.md and Phase A reports remain unchanged.


## Bounded implementation authorization — 2026-11-24

The owner separately authorized the limited Fast-mode infrastructure and additive migration 011 tested only on isolated synthetic PostgreSQL. This does not change this ADR's Proposed status or authorize applying the migration to the primary database, adding a real API key, enabling remote inference, or paid activation. Implementation and test evidence: [runbook](../AI_GATEWAY_IMPLEMENTATION_FA.md).
