# apps/api

[Root rules](../../AGENTS.md) apply. Inspect [NestJS entry](src/main.ts), [OpenAPI](../../packages/contracts/spec/openapi.json) and [operations](../../packages/contracts/spec/operation_registry.json) before defining DTOs or routes. Resolve missing contracts first. Controllers guard, validate and serialize typed errors. Services verify server-authenticated UID, context ownership, authorization and revision CAS before writes. Enforce request keys and transactional locks. Only the backend decides price, inventory and mutations. Test stale and unauthorized calls for zero side effects.
