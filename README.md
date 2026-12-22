# TraVi

TraVi is a mobile accommodation project for travellers who want to compare rooms, understand the total price for a stay and check cancellation terms before booking. The planned assistant uses room data and user-provided images or voice to help narrow the choice. The backend owns prices, availability, permissions and confirmed changes.

[View the approved interactive prototype in Figma](https://www.figma.com/design/8K1dUxi6mLrXEN6pxPFbUC?version-id=2434218251336150015&node-id=1-4) · Private design demo, access required.

## What works today

| Scope | Delivery |
| --- | --- |
| Implemented | SL00 development client diagnostics, NestJS health API, Prisma migration, worker connectivity and isolated adapter probes |
| Verified | PostgreSQL transaction and outbox tests, Android emulator runtime and push, iOS Simulator build and startup |
| Partial | iOS anonymous authentication, SecureStore and TTS failed in the final run. AI quality and device coverage remain open. [Acceptance record](docs/SL00_Compatibility.md) |
| Planned | Search, comparison, saved stays, booking, cancellation, weather, assistant and watches. Product acceptance is pending for all 70 UAC and 179 UI states. |

## System design

```mermaid
flowchart LR
  Phone[Expo / React Native] -->|ID token| API[NestJS API]
  Phone --> Auth[Firebase Auth]
  API -->|Prisma| DB[(PostgreSQL)]
  DB -->|Outbox| Worker[pg-boss worker]
  API -. planned .-> Providers[AI and media adapters]
  Worker -. planned .-> Push[Expo Push]
```

The workspace separates [mobile](apps/mobile), [API](apps/api), [worker](apps/worker) and [database infrastructure](infra). Shared [domain](packages/domain), [contracts](packages/contracts), [design tokens](packages/design-tokens) and [fixtures](packages/test-fixtures) keep feature work aligned with the approved design.

## Quick start

Use a short checkout path, Node 24.18.0 and pnpm 11.25.0. The first install needs a populated package cache or registry access. Run in PowerShell from the repository root. The loopback URL below is a placeholder for Prisma code generation. These checks need no live service or cloud credentials.

```powershell
pnpm install --offline --frozen-lockfile --strict-peer-dependencies
$env:DATABASE_URL='postgresql://127.0.0.1:55432/ie307_sl00_dev'
pnpm --dir apps/api exec prisma generate
pnpm build
pnpm check:mobile
pnpm test:adapters
```

On Windows with PostgreSQL 18.3, run `pnpm smoke:db:windows` to create a disposable cluster, apply migrations twice, check the worker and run transaction and HTTP tests. [Run the API, worker, Auth Emulator and mobile diagnostics](docs/Local_Runbook.md).

## Review and contribute

GATE 0 closed with E1–E6 carry-overs. [SL01 identity, shell and context](docs/SL01.md) are under local review. Start with the [documentation index](docs/README.md), [closeout](docs/Repository_Closeout.md), [backlog](docs/Implementation_Backlog.csv), [toolchain decision](docs/ADR-001_SL00_Toolchain.md) and [release manifest](docs/Release_Manifest.json). Follow [CONTRIBUTING](CONTRIBUTING.md) for review and testing.

Private IE307 coursework. Asset provenance and publication rights require separate review.
