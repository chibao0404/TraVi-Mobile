[SL05 · Weather](SL05.md) · GATE 1 CLOSED_WITH_CARRY_OVERS / ANDROID_CORE_ACCEPTED · SL01–04 MERGED_VERIFIED · GATE 2 OPEN · WAITING_FOR_OWNER_REVIEW · SL06 NOT_STARTED. Earlier entries historical.

[SL04 · UX Correction §80–81](SL04_UX.md) · WAITING_FOR_OWNER_REVIEW · E04.01–08 PARTIAL · GATE 1 OPEN · SL05 NOT_STARTED. Previous entries are historical.

[SL04 · Correction F01–F04](SL04_Correction.md) · WAITING_FOR_OWNER_REVIEW · E04.01–08 PARTIAL · GATE 1 OPEN · SL05 NOT_STARTED. Previous entries are historical.

[SL04 · WAITING_FOR_OWNER_REVIEW](SL04.md) · E04.01–08 PARTIAL · GATE 1 OPEN · SL03 MERGED_VERIFIED 0a4a41f · SL05 NOT_STARTED. Previous records are historical.

[SL03 · OWNER_ACCEPTED · 2fbb1a8](SL03_Closeout.md) · E03 PARTIAL · GATE 1 OPEN · SL04 DESIGN_APPROVED / NOT_STARTED. Integration receipt external. Earlier entries are historical.

[SL03 Header & Account · Owner retest](SL03_Polish.md) · [Component Contract](Component_Contract.md)

[SL03 Owner UX · WAITING_FOR_OWNER_REVIEW](SL03_Owner_UX.md) · GATE 1 OPEN · E03 PARTIAL · Android fixture only. No publication or SL04.

[SL03 Owner UX · Component Contract](Component_Contract.md) · [Navigation](Navigation.md) · D01–D06 approved delta

[SL03 Correction · WAITING_FOR_OWNER_REVIEW](SL03_Correction.md) · b0671a0 · GATE 1 OPEN · E03 PARTIAL · iOS BLOCKED. Prior entries are historical. No publication or SL04.

[SL03 · WAITING_FOR_OWNER_REVIEW](SL03.md) · GATE 1 OPEN · E03 PARTIAL · 604883c

Owner approved D01–D06 on merged SL02 base 440af2b. Local review only. Preserve E1–E6. No push, PR, CI, merge or SL04. Earlier entries below are historical.

[SL02 · OWNER_ACCEPTED và bằng chứng Android](SL02.md) · GATE 1 OPEN

# Engineering index

[SL01 · setup, owner demo, acceptance and PR draft](SL01.md)

| Start here | Scope |
|---|---|
| [Checkpoint](../CHECKPOINT.md) · [Repository closeout](Repository_Closeout.md) | Review boundary, history, backup and rollback |
| [Source structure](Architecture.md) | Folders, layers and dependency direction |
| [Local runbook](Local_Runbook.md) · [ADR 001](ADR-001_SL00_Toolchain.md) | Setup, offline checks and toolchain |
| [Backlog](Implementation_Backlog.csv) · [UAC](UAC_Implementation_Matrix.csv) · [UI states](UI_State_Implementation_Matrix.csv) | Slice dependencies and pending product tests |
| [OpenAPI](../packages/contracts/spec/openapi.json) · [API conventions](../packages/contracts/spec/API_Conventions.md) · [Provenance](../packages/design-tokens/Asset_Provenance.csv) | Contracts and assets |
| [GATE 0 matrix](SL00_Compatibility.md) · [Manifest](Release_Manifest.json) | Current acceptance, versions and evidence paths |
| [Android](SL00_Android_Runtime.md) · [Push](SL00_Expo_Remote_Push.md) · [iOS](SL00_iOS_CI.md) | Device coverage and known gaps |
| [Groq diagnostic](SL00_Groq_Capability_Diagnostic.md) · [Offline hardening](SL00_Groq_Offline_Hardening.md) · [Test plan](SL00_Groq_Test_Plan.md) | Historical experiments and evaluation limits |
| [R2](evidence/sl00-r2-integration-spike.json) · [Evidence directory](evidence) | Sanitized original runs. Historical plans grant no new execution authority. |

## Context by task

For approved product work use the owner's external 4_TraVi_Implementation_Final_v1.1.zip, IE307_Implementation_Spec_v1.1.md, 01_Specification/Domain_Transactions.md and 04_Mobile/Mobile_Implementation.md. Reviewed locally outside Git. Request access if unavailable. Report conflicts with contract or code before changes. v1.1 governs SL01.

| When | Read alongside the index above |
|---|---|
| Architecture and decisions | [Overview](../README.md), [apps](../apps), [packages](../packages), [Compose](../infra/compose.yaml) and ADR 001 |
| Product and slices | Filter backlog, UAC and UI matrices by approved slice. Follow [agent routing](../AGENTS.md) |
| API operations | Match OpenAPI to [registry](../packages/contracts/spec/operation_registry.json), [examples](../packages/contracts/spec/Contract_Examples.json) and [profile](../packages/contracts/spec/runtime_profile.json) |
| Data and concurrency | [Schema](../infra/prisma/schema.prisma), [migrations](../infra/prisma/migrations), [seed and IDs](../packages/test-fixtures/data) |
| Design | [Tokens](../packages/design-tokens/Design_Tokens.v1.2.json), provenance, UI matrix and approved prototype linked from overview |
| AI evaluation | [Schemas, tools and registries](../packages/contracts/spec/ai) plus diagnostic evidence. Fixtures only |
| Quality and operations | [Scripts](../package.json), [mock harness](../scripts/sl00-ci), [API tests](../apps/api), runbook and compatibility matrix |
| Historical claims | [SHA map](SL00_History_Map.csv), [inventory](Repository_Inventory.csv), release manifest and external SL00-original.bundle in RC1 |
| Delivery and review | [Standards validation](Agent_Engineering_Standards.md), [Git policy](../CONTRIBUTING.md) |
- [Kịch bản kiểm thử Trợ lý](Kich_Ban_Tro_Ly.md)
