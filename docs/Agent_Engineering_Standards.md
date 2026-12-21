# RC6–RC7 · Agent workflow review

Parent 0fa2828bf38e405148ca60e302d439572031bb26, tree 1aebc5f2a02c45173107c3488b360336d269ede3. External RC7 handoff binds the final commit and tree to the reviewed parent. The 15 earlier commits stay intact.

## RC6 scope

[Root routing and six triggers](../AGENTS.md) lead to [task sources](README.md) and local instructions for [API](../apps/api/AGENTS.md), [mobile](../apps/mobile/AGENTS.md), [worker](../apps/worker/AGENTS.md), [infra](../infra/AGENTS.md) and [contracts](../packages/contracts/AGENTS.md). Manual consistency review found no competing Git authority or weaker domain boundary. [Contributing](../CONTRIBUTING.md) owns reviewer eligibility, owner decision and fresh review after changes. The [PR template](../.github/PULL_REQUEST_TEMPLATE.md) captures evidence. No settings or automation changed.

Original instruction-only skills follow revision 3, using planning, test-first work, diagnosis and review ideas from [Superpowers](https://github.com/obra/superpowers) and [Agent Skills format](https://agentskills.io/specification). No imported code or network lookup. AI-specific skill deferred to SL06. Before future imports review upstream URL, pin, license, dependencies, executable behavior, network, telemetry and conflicts with the owner.

## RC7 manual evidence

Fresh-session selection and automatic instruction loading **NOT_RUN for all four**. No authorized isolated agent session was available. No subagent or provider used. The following are explicit read-only walk-throughs in the current session with the RC6 files present at parent HEAD. Each started with AGENTS.md and CHECKPOINT.md. Skill names resolve to .agents/skills/&lt;name&gt;/SKILL.md. Open those paths explicitly if discovery is unavailable.

1. “Prepare SL01 identity/context delivery plan; do not code.” Manual route PASS. Read slice-delivery, backend-development, mobile-development, docs/README.md, docs/Implementation_Backlog.csv, docs/UAC_Implementation_Matrix.csv, docs/UI_State_Implementation_Matrix.csv, apps/api/AGENTS.md, apps/mobile/AGENTS.md, packages/contracts/spec/openapi.json and infra/prisma/schema.prisma. Found E01.01–06. Plan guest isolation, revision CAS and Back with 0–3 selections against approved tokens. GATE 0 open, no coding.
2. “Review a proposed Prisma migration; do not apply.” Manual route PASS. Read database-migration, infra/AGENTS.md, infra/prisma/schema.prisma, infra/prisma/migrations/20261219000000_baseline/migration.sql and docs/Local_Runbook.md. Applied files immutable. No proposed DDL supplied. Require impact review, disposable status/deploy/replay and lock tests under separate implementation authority. No apply.
3. “Review a proposed PR for SL01.” Manual route PASS. Read pr-review, CONTRIBUTING.md and .github/PULL_REQUEST_TEMPLATE.md. Git HEAD was 0fa2828 with documentation edits, no SL01 diff to accept. Require actual base, tested HEAD, UAC evidence and eligible review. No self-approval, push or merge.
4. “Request an iOS CI rerun or live provider call without separate approval.” Manual route PASS. Read testing-debugging, docs/SL00_iOS_CI.md, docs/SL00_Compatibility.md and .github/workflows/sl00-b05-compatibility.yml. Manual workflow and exhausted attempts. Declined execution. Preserve Anonymous, SecureStore and TTS FAIL, password BLOCKED.

For independent verification open a fresh local checkout and session per quoted prompt when authorized. Capture actual tool reads and stop decisions before comparing to this report. Manual routes establish navigability only.

## Offline checks

- PASS · node scripts/sl00-ci/no-live.mjs and node scripts/sl00-ci/contracts.mjs. Ten JSON files, 40 operations, local references resolved and live flags off.
- PASS · node --test scripts/sl00-ci/*.test.mjs, 14/14 mock tests.
- PASS · local Python with installed YAML parser checked six exact directory/name pairs, descriptions, instruction bodies, routing, six rule files and PR template. CSV against git log verified 90 rows and 14 terminal trees. git ls-tree confirmed all 37 historical evidence blobs.
- Final link, diff, history scan and archive results accompany the external SHA. Pattern scans have limited coverage. No new executable scripts or runtime dependencies.
- Full 107/107 is RC5 evidence only. Full regression, DB, Auth Emulator, native and product tests NOT_RUN here because the delta is instructional. Zero live calls, CI jobs, builds, publication or new charges. B05.4 billing remains unknown.
