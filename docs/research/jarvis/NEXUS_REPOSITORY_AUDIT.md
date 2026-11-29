# NEXUS repository audit

Reviewed 2026-11-29, Asia/Tehran. NEXUS baseline: `0804f31`. JARVIS local revision: `35d78687622ac1083e60fccebfc4ddc567f121db`.

## Preservation and Git

Workspace: `C:/Users/DELL/NEXUS`, branch `feat/n8n-task-report-workflow`. Before the authorized fast-forward, an ACL-restricted backup outside the repository captured 543 modified/untracked files, 58,460,677 bytes, SHA-256 manifest, staged/unstaged binary patches, status, branches and stashes. The backup contains local working material and must not be published; it is not a database backup.

`0804f31` added only `docs/NEXUS_RESUME_CHECKPOINT_2026-10-25.md`; the destination did not exist, the index had no unresolved merges, and old HEAD was an ancestor. Only `git merge --ff-only 0804f31` was used. Afterwards all 543 file hashes matched and porcelain status was byte-identical. No reset, stash, rebase or branch deletion occurred.

Initial inventory: 128 porcelain entries, six local branches, 34 remote references including symbolic HEAD, 426 commits across all refs, zero stashes. Directory entries expand into multiple files. The complete original-entry classification and branch list follow below.

## Architecture and local-only work

NestJS modular monolith, React/Vite TypeScript UI, PostgreSQL, Docker/n8n. CodeGraph inspected module wiring, identity, Router, executors, ModelService, registries and autonomous run controls.

- Task and Memory executors enforce ownership/capabilities; writes use previews, payload/version-bound one-use approvals, cancellation and audit.
- Assistant reads and daily planning are deterministic and use executor/DB filters, counts and completeness metadata.
- Temporary owner/session-scoped chat context is separate from consented persistent memory.
- ModelService generates text, with Ollama/mock and disabled remote entries. Remote Guard controls consent, quotas, reservation and unknown outcomes.
- Autonomous runs currently use a synthetic planner/tool, bounded checkpoints and a PostgreSQL store. The task/memory autonomous tool seams are disabled. This is not a working autonomous researcher.
- Local changes include migrations 006–011, memory, task agents, planner, gateway/context, synthetic autonomy, tests and current robot UI. They are not on GitHub merely because tests pass. ADRs 0008–0010 remain Proposed; proposed SQL 012 is outside the auto-migration directory.

The GitHub connector found 30 open PRs, including #1, #27 (parallel email auth), #30 (legacy UI draft), #31 (n8n). None was merged/rewritten. API CI run 40192505332 and PostgreSQL run 40192505288 succeeded on `0804f31`, not on the uncommitted implementation. Remote auth/deployment ADR numbering may collide with local 0008/0009: reconcile decisions before combining branches.

## Fresh verification

| Check | Actual result | Scope |
|---|---|---|
| API unit tests | PASS: 448 tests, 38 suites | Local synthetic/mocked tests |
| HTTP/e2e | PASS: 61 tests, 3 suites | Synthetic in-process HTTP |
| Frontend tests | PASS: 82 | Local |
| API build | PASS | Nest build |
| API TypeScript | PASS | tsc --noEmit --incremental false |
| Web TypeScript/build | PASS | tsc + Vite; JS 385.37 kB / gzip 116.99 kB |
| Autonomous PostgreSQL | PASS: 19 groups | Disposable independent PostgreSQL, restart/audit/no-replay |
| Gateway PostgreSQL | PASS: 27 groups | Independent PostgreSQL and fake HTTP; zero online inference |
| Compose configuration | PASS | Syntax only |
| Diff whitespace | PASS | git diff --check |
| Lint | NOT CONFIGURED | Neither package has a lint script |
| Current browser interaction QA | NOT RUN | API :3000 and web :5173 were not listening |
| JARVIS dynamic tests | BLOCKED | Security risks; no proven disposable sandbox |

Commands: each app's npm test/build scripts; API test:e2e -- --runInBand --silent; installed ts-node CLI for autonomous-postgres.integration.ts and gateway-free-postgres.integration.ts. Test containers/networks/volumes were removed only after ownership-label verification. No main database migration or user-data query was run.

Runtime snapshot: PostgreSQL container healthy; n8n healthz HTTP 200; Ollama version endpoint HTTP 200 and qwen3:1.7b installed, 1.4 GB on disk. API/web health failed with no listener. No service restart or n8n execution occurred. End-to-end runtime readiness is not established.

A subsequent `BEGIN READ ONLY` metadata query confirmed primary `schema_migrations` contains 001–009 only. Local 010/011 are not applied there. No task, memory, credential or customer row was read; no schema/data was changed. Starting the Compose API as configured would run the migration runner, so it was deliberately not started during this audit.

## Publication gates

Signature scans covered 611 tracked/untracked path candidates (binary/large files excluded) and 656 text blobs across Git refs: no tested key/private-key signatures found. This heuristic is not proof of secret absence. Ignored .env/config, browser artifacts, indexes, screenshots and dumps must not be published. Keys were not printed.

API npm audit reports 23 affected package entries: 4 High, 19 Moderate, zero Critical. Web audit reports zero. These are package/metavulnerability counts, not 23 independent exploitable flaws. High paths include platform-express/multer, body-parser and joi; exact applicability requires review. Do not blindly apply audit's major-version/downgrade suggestions.

Current PostgreSQL CI still rejects any migration count other than five; local code now has eleven. Its legacy task/audit checks also need revalidation after ownership migrations. This is a source-publication blocker, not a passing CI claim. No workflow was edited.

ContentIdeasController (`apps/api/src/content-ideas/content-ideas.controller.ts:71`) has no owner guard, unlike task/memory/chat. Whole-product multi-user isolation must not be claimed. Keep loopback-only; this existing module was not modified.

Decision: hold the integrated application batch until dependency, CI and branch/ADR compatibility issues are resolved. Publish only the reviewed research package on a separate draft branch. Existing local source and docs are preserved, not discarded.

## Original-entry classification

The following inventory is generated from the pre-fast-forward snapshot. HOLD means preserved locally. Expanded-file hashes remain only in the protected backup.

| Status | Original path | Classification |
|---|---|---|
| ` M` | `apps/api/.env.example` | APPLICATION_HOLD |
| ` M` | `apps/api/package-lock.json` | APPLICATION_HOLD |
| ` M` | `apps/api/src/ai/mock-model.provider.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/app.module.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/audit/audit.controller.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/audit/audit.module.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/audit/audit.service.spec.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/audit/audit.service.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/config/env.validation.spec.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/config/env.validation.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/database/database.service.spec.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/database/database.service.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/feedback/feedback.controller.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/feedback/feedback.module.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/feedback/feedback.service.spec.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/feedback/feedback.service.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/tasks/tasks.controller.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/tasks/tasks.module.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/tasks/tasks.service.spec.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/src/tasks/tasks.service.ts` | APPLICATION_HOLD |
| ` M` | `apps/api/test/app.e2e-spec.ts` | APPLICATION_HOLD |
| ` M` | `apps/web/package.json` | APPLICATION_HOLD |
| ` M` | `apps/web/src/App.tsx` | APPLICATION_HOLD |
| ` M` | `apps/web/src/components/nexus/ModuleNodes.tsx` | APPLICATION_HOLD |
| ` M` | `apps/web/src/components/nexus/NeuralField.tsx` | APPLICATION_HOLD |
| ` M` | `apps/web/src/components/nexus/Shell.tsx` | APPLICATION_HOLD |
| ` M` | `apps/web/src/lib/modules.ts` | APPLICATION_HOLD |
| ` M` | `apps/web/src/styles.css` | APPLICATION_HOLD |
| `??` | `.codegraph/` | LOCAL_ARTIFACT_DO_NOT_PUBLISH |
| `??` | `.playwright-cli/` | LOCAL_ARTIFACT_DO_NOT_PUBLISH |
| `??` | `apps/api/package-lock.before-webpack-fix.json` | LOCAL_BACKUP_OR_REFERENCE_HOLD |
| `??` | `apps/api/scripts/gateway-benchmark.cjs` | APPLICATION_HOLD |
| `??` | `apps/api/src/accounting/` | APPLICATION_HOLD |
| `??` | `apps/api/src/agent/` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/README.md` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/chat-context-security.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/chat-context.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/chat-context.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/chat-session.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/chat.controller.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/chat.controller.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/gateway-benchmark.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/gateway-benchmark.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/gateway-context.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/gateway.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/intelligent-gateway.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/model-chat-context.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/model-provider.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/model-registry.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/model.service.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/model.service.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/nexus-identity.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/ollama-model.provider.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/ollama-model.provider.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/openai-compatible.provider.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/openai-compatible.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/remote-access.controller.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/remote-access.service.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/ai/remote-access.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/database/migrations/006_create_persistent_memory.sql` | APPLICATION_HOLD |
| `??` | `apps/api/src/database/migrations/007_preserve_memory_provenance.sql` | APPLICATION_HOLD |
| `??` | `apps/api/src/database/migrations/008_task_ownership_and_approvals.sql` | APPLICATION_HOLD |
| `??` | `apps/api/src/database/migrations/009_memory_agent.sql` | APPLICATION_HOLD |
| `??` | `apps/api/src/database/migrations/010_remote_access_guard.sql` | APPLICATION_HOLD |
| `??` | `apps/api/src/database/migrations/011_gateway_free_quotas.sql` | APPLICATION_HOLD |
| `??` | `apps/api/src/memory/` | APPLICATION_HOLD |
| `??` | `apps/api/src/tasks/daily-snapshot.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/tasks/task-read.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/tasks/task-security.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/tasks/task-validation.spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/src/tasks/task-validation.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/agent-postgres.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/agent-security.e2e-spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/assistant-read.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/autonomous-postgres.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/autonomous-run.e2e-spec.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/gateway-chat.scenarios.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/gateway-free-postgres.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/helpers/` | APPLICATION_HOLD |
| `??` | `apps/api/test/memory-agent-postgres.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/memory-ollama.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/memory-postgres.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/phase-a-persian.scenarios.json` | APPLICATION_HOLD |
| `??` | `apps/api/test/remote-access-postgres.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/remote-deadline.scenarios.ts` | APPLICATION_HOLD |
| `??` | `apps/api/test/task-agent-postgres.integration.ts` | APPLICATION_HOLD |
| `??` | `apps/web/DESIGN_SYSTEM.md` | APPLICATION_HOLD |
| `??` | `apps/web/TASK_COMMANDS.md` | APPLICATION_HOLD |
| `??` | `apps/web/package-lock.json` | APPLICATION_HOLD |
| `??` | `apps/web/src/components/nexus/AgentWorkspace.tsx` | APPLICATION_HOLD |
| `??` | `apps/web/src/components/nexus/AssistantReadResult.tsx` | APPLICATION_HOLD |
| `??` | `apps/web/src/components/nexus/AutonomousActivityPanel.tsx` | APPLICATION_HOLD |
| `??` | `apps/web/src/components/nexus/MemoryPanel.tsx` | APPLICATION_HOLD |
| `??` | `apps/web/src/components/nexus/MemorySession.tsx` | APPLICATION_HOLD |
| `??` | `apps/web/src/components/nexus/TaskAgentStatusPanel.tsx` | APPLICATION_HOLD |
| `??` | `apps/web/src/components/nexus/TaskWriteConfirmation.tsx` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/agent-orchestrator.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/agent-registry.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/autonomous-run.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/backend-agent.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/chat.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/memory.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/task-agent-status.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/task-commands.ts` | APPLICATION_HOLD |
| `??` | `apps/web/src/lib/task-write-commands.ts` | APPLICATION_HOLD |
| `??` | `apps/web/tests/` | APPLICATION_HOLD |
| `??` | `docs/AGENT_ORCHESTRATOR.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/AGENT_WORKSPACE.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/AI_GATEWAY.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/AI_GATEWAY_IMPLEMENTATION_FA.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/AUTONOMOUS_AGENT_PHASE1_FA.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/BACKEND_ORCHESTRATION.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/INTELLIGENT_CORE_ROADMAP_FA.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/MEMORY_AGENT.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/MEMORY_PHASE1.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/PHASE_A_40_SCENARIOS_FA.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/PHASE_A_CHAT_FA.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/TASK_AGENT_EXECUTION.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/adr/0008-ephemeral-multiturn-chat.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/adr/0009-intelligent-core-multimodel-gateway.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/adr/0010-supervised-autonomous-execution.md` | DOCUMENTATION_REVIEW |
| `??` | `docs/benchmarks/` | DOCUMENTATION_REVIEW |
| `??` | `docs/proposals/` | DOCUMENTATION_REVIEW |
| `??` | `docs/research/` | DOCUMENTATION_REVIEW |
| `??` | `graphify-out/` | LOCAL_ARTIFACT_DO_NOT_PUBLISH |
| `??` | `nexus-design-reference.png.png` | LOCAL_BACKUP_OR_REFERENCE_HOLD |
| `??` | `output/` | LOCAL_ARTIFACT_DO_NOT_PUBLISH |
| `??` | `package-lock.json` | LOCAL_BACKUP_OR_REFERENCE_HOLD |

Counts: {'APPLICATION_HOLD': 103, 'LOCAL_ARTIFACT_DO_NOT_PUBLISH': 4, 'LOCAL_BACKUP_OR_REFERENCE_HOLD': 3, 'DOCUMENTATION_REVIEW': 18}

## Branch inventory

```text
feat/dashboard-ui|1273d02|
feat/local-prototype-foundation|a497a65|
feat/lovable-neural-fiber-integration-clean|53c1822|[behind 6]
feat/n8n-task-report-workflow|0804f31|
feat/neural-core-home|9ffbf4b|
feat/neural-dashboard-polish|7d5cbbd|
origin|aef37b4|
origin/ci/compose-config-active-branch|56f0b69|
origin/docs/consolidated-documentation-status|b9740e2|
origin/docs/local-to-vps-deployment-boundary|f95adf5|
origin/docs/propose-authentication-boundary|2ef4c17|
origin/docs/reconcile-roadmap-current-state|37d9372|
origin/feat/dashboard-ui|1273d02|
origin/feat/local-email-auth-foundation|079a1ab|
origin/feat/local-prototype-foundation|a497a65|
origin/feat/lovable-neural-fiber-integration|e95f6c9|
origin/feat/lovable-neural-fiber-integration-clean|59b88f6|
origin/feat/n8n-task-report-workflow|0804f31|
origin/feat/neural-core-home|9ffbf4b|
origin/feat/neural-dashboard-polish|7d5cbbd|
origin/feat/task-priority-hardening|2ee53a2|
origin/fix/production-db-url-joi-schema|a2f993c|
origin/fix/reject-prototype-database-url-in-production|2866a2f|
origin/fix/require-database-url-in-production|7cb7ddb|
origin/fix/retire-bache-mahal-task-project|372bc4a|
origin/main|aef37b4|
origin/review/task-api-hardening-findings|18df394|
origin/test/app-controller-status|74111e1|
origin/test/audit-controller-validation|27a2ff8|
origin/test/audit-query-validation|df131bf|
origin/test/audit-service-query-contract|e18ad3c|
origin/test/content-ideas-controller-validation|36ac088|
origin/test/content-ideas-partial-update|96cc964|
origin/test/feedback-controller-validation|41d07cb|
origin/test/feedback-service-contract|ea2da3b|
origin/test/task-audit-update-integration|0f15e94|
origin/test/task-controller-validation|1d9db93|
origin/test/task-transition-conflict-and-terminal-cases|1d320dc|
origin/test/tasks-service-concurrency|9ab8167|
origin/test/tool-policy-deny-by-default|038e46b|
```

## Dependency audit inventory

| Package | Severity | Direct |
|---|---|---|
| `@jest/core` | moderate | False |
| `@jest/expect` | moderate | False |
| `@jest/globals` | moderate | False |
| `@jest/reporters` | moderate | False |
| `@jest/transform` | moderate | False |
| `@nestjs/cli` | moderate | True |
| `@nestjs/platform-express` | high | True |
| `babel-jest` | moderate | False |
| `babel-plugin-istanbul` | moderate | False |
| `body-parser` | high | False |
| `glob` | moderate | False |
| `jest` | moderate | True |
| `jest-circus` | moderate | False |
| `jest-cli` | moderate | False |
| `jest-config` | moderate | False |
| `jest-resolve-dependencies` | moderate | False |
| `jest-runner` | moderate | False |
| `jest-runtime` | moderate | False |
| `jest-snapshot` | moderate | False |
| `joi` | high | True |
| `minimatch` | moderate | False |
| `multer` | high | False |
| `test-exclude` | moderate | False |
