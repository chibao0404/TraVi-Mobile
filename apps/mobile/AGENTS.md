# apps/mobile

[Root rules](../../AGENTS.md) apply. Start with [Expo Router](app/index.tsx), [state mapping](../../docs/UI_State_Implementation_Matrix.csv) and [approved tokens](../../packages/design-tokens/Design_Tokens.v1.2.json). Preserve navigation, return selections and motion preferences. Use native Firebase. Web mocks cannot establish device coverage. Check auth, permission denial, loading, error, offline recovery and accessibility. From SL01 use resource strings with Vietnamese fallback and localized errors, dates and money. Avoid embedded secrets and token logs.
