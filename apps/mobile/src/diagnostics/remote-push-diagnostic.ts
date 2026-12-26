const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function resolvePushProject(manifestProject: unknown, easProject: unknown) {
  const ids = [manifestProject, easProject].filter(value => value !== undefined && value !== null);
  if (ids.length === 0 || ids.some(value => typeof value !== "string" || !uuid.test(value))) return null;
  const projects = ids.map(value => (value as string).toLowerCase());
  return projects.every(value => value === projects[0]) ? projects[0] : null;
}

export function pushFixtureEvent(data: unknown) {
  if (!data || typeof data !== "object") return null;
  const fields = data as Record<string, unknown>;
  return Object.keys(fields).length === 2 && fields.kind === "SL00_PUSH"
    && typeof fields.eventId === "string" && uuid.test(fields.eventId) ? fields.eventId : null;
}

export function isDiagnosticExpoToken(value: unknown): value is string {
  return typeof value === "string" && /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,128}\]$/.test(value);
}
