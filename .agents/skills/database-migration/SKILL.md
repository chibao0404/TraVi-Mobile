---
name: database-migration
description: Review or change Prisma migrations, constraints or indexes.
---

# database-migration

Read [infra rules](../../../infra/AGENTS.md). Compare DDL and schema with existing data assumptions. Identify destructive operations, locking and rollback risk. Propose additive changes and recovery from verified backup or forward repair. For authorized disposable tests follow the [runbook](../../../docs/Local_Runbook.md), check migrate status before and after deploy, replay and test constraint violations and concurrency. Return a risk decision. Review alone permits no apply.
