# infra

[Root rules](../AGENTS.md) apply. Compare [Prisma schema](prisma/schema.prisma) with [migration history](prisma/migrations). Applied migrations are immutable. Inspect constraints, partial indexes and transaction row locks. Use disposable local PostgreSQL only for migration tests. Never reset shared or live databases. No schema change during closeout.
