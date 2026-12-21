# apps/worker

[Root rules](../../AGENTS.md) apply. Inspect the [worker entry](src/main.ts) and [transaction storage](../../infra/prisma/schema.prisma). Follow Domain_Transactions for transactional outbox and pg-boss. Persist events with the owning transaction, deduplicate replay, respect retry limits and deadlines and acknowledge after durable outcome. Test rollback and interrupted delivery. Use fixture dispatch only unless separately authorized.
