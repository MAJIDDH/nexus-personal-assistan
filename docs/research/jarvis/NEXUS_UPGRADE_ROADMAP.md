# Proposed upgrade roadmap

2026-11-29. Research only; no feature implementation or ADR acceptance is authorized. No JARVIS copying without a compatible grant. Preserve robot, seven agent definitions, existing approvals, PostgreSQL, NestJS and n8n.

| Priority | Goal / probable files | Architecture/dependencies | Risk, complexity, resources | Acceptance/tests | Rollback |
|---|---|---|---|---|---|
| P0 | Security/stability: API lock, CI workflow, content-ideas, ADR index | Assess/fix advisories narrowly; isolated migration CI; plan content ownership; reconcile parallel auth/ADRs | High impact, medium effort, little runtime cost | Exact-head API/web/e2e/PG CI; no advisory regression; domain cross-owner denial; no unapproved real migration | Small commits; reviewed artifact; restore plan, no automatic schema rollback |
| P1 | HUD state projection: Shell, NeuralField, CSS | Actual activity→existing robot; bounded optional audio bars | Low–medium risk, medium effort/GPU | 390/1440, reduced motion/hidden tab, no overlap, accessible controls, honest status | Isolated UI revert, no DB |
| P2 | Persian voice/wake: future audio adapter + chat | Push-to-talk first, local Whisper int8, opt-in wake; independent TTS transfer consent | Privacy/false activation, high effort/CPU/RAM | Persian/noise corpus, mic revoke, no transcript-authorized writes, timeout, no auto-download | Disable audio, retain text, unload weights |
| P3 | Safe computer control: tool registry + local broker | Narrow read-only first; approved paths/executables; OS isolation; bound write approvals | High security, high effort, medium RAM | Injection/path/UNC/SSRF/stale approval/clipboard/screen denial; no model code/shell | Kill switch, revoke scopes, reconcile unknown |
| P4 | Background missions/live visualization: run/store/controller/panel | Separately approve proposed schema/worker; one lease; checkpoints; read-only research with citations/egress guard | High reliability/privacy, high effort, one heavy worker | Restart/crash/no replay, owner scope, cancel/deadline, evidence-grounded completion, bounded queue | Disable/drain worker, retain run rows |
| P5 | Multi-agent intelligence: ModelService/registry/planner | Benchmark real planner, typed proposals, independent tool policy, budget/recipient consent; Council later | High cost/quality risk, very high effort, may exceed 8 GB | Persian planning corpus, hostile outputs, step/cost caps, no recursive uncontrolled delegation | Explicit local/mock fallback; disable Council/remote |

First development proposal: P0 only, split into dependency applicability/version selection, migration-CI compatibility, then content-ideas identity/ownership design and tests. Do not append months of unrelated application code to n8n PR #31. Use a reviewed consolidation branch with dependency-aware commits after blockers are cleared.

Every batch needs explicit scope, preserved working state, synthetic tests, staged secret scan, independent review, Draft PR and exact-head CI. Sensitive dependency/auth/schema decisions remain subject to owner review. No PR, especially #1, may be merged by this research mission.
