import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { caseObservation, EVENT_CASES, isExpoToken, isPushUuid, pushDigest, PUSH_PACKAGE } from "./sl00-push-transport.js";
import type { createExpoPushTransport, Phase, PushCase, TransportResult } from "./sl00-push-transport.js";

const minute = 60_000;
const hour = 60 * minute;
const limits = { registration: 3, sends: 3, receipts: 6 } as const;
const ownerHash = (uid: string) => createHash("sha256").update(uid).digest("hex");

type Attempt = {
  at: number;
  status: TransportResult["status"] | "DISPATCHING";
  code?: string;
  http?: number;
  retryAfterSeconds?: number;
  latencyMs?: number;
  completedAt?: number;
};
type PushEvent = {
  eventId: string;
  scenario: PushCase;
  tokenDigest: string;
  send: Attempt;
  receipt: Attempt[];
  ticketId?: string;
  observation?: { phase: Phase; at: number };
};
export type PushState = {
  version: 1;
  runId: string;
  projectId: string;
  ownerHash?: string;
  targetDigest?: string;
  cleared: boolean;
  confirmed: boolean;
  blocked: boolean;
  registration: number[];
  events: PushEvent[];
};

export function newPushState(runId: string, projectId: string): PushState {
  return { version: 1, runId, projectId, cleared: false, confirmed: false, blocked: false, registration: [], events: [] };
}

export function safePushStatus(state: PushState, now = Date.now()) {
  return {
    runId: state.runId,
    projectId: state.projectId,
    packageName: PUSH_PACKAGE,
    paired: Boolean(state.ownerHash) && !state.cleared,
    digest: state.targetDigest,
    confirmed: state.confirmed,
    blocked: state.blocked,
    cleared: state.cleared,
    limits,
    usage: {
      registration: state.registration.length, sends: state.events.length,
      receipts: state.events.reduce((sum, event) => sum + event.receipt.length, 0), retries: 0, groq: 0,
    },
    registrationsAt: state.registration,
    events: state.events.map(({ ticketId, ...event }) => ({
      ...event, ticketDigest: ticketId ? pushDigest(ticketId) : undefined,
      nextReceiptAt: receiptTime(event, Boolean(ticketId), now),
    })),
  };
}

function receiptTime(event: Omit<PushEvent, "ticketId">, hasTicket: boolean, now: number) {
  const last = event.receipt.at(-1);
  if (!hasTicket || event.send.status !== "TICKET_ACCEPTED" || event.receipt.length >= 2 || now >= event.send.at + 24 * hour) {
    return undefined;
  }
  if (last && !["PENDING_RECEIPT", "DISPATCHING", "UNKNOWN"].includes(last.status)) return undefined;
  return event.send.at + (event.receipt.length ? 30 : 15) * minute;
}

export function createPushRun(options: {
  state: PushState;
  pairCode: string;
  persist(state: PushState): void;
  transport: ReturnType<typeof createExpoPushTransport>;
  now?: () => number;
  newEventId?: () => string;
  receiptOnly?: boolean;
}) {
  const { state, pairCode, persist, transport, receiptOnly } = options;
  const now = options.now ?? Date.now;
  const newEventId = options.newEventId ?? randomUUID;
  let currentToken: string | undefined;
  let registrationPermitAt: number | undefined;
  let operatorBusy = false;

  const isOwner = (uid: string) => state.ownerHash === ownerHash(uid) && !state.cleared;
  const status = () => safePushStatus(state, now());
  function goodPair(details: { pairCode?: unknown; projectId?: unknown; packageName?: unknown }) {
    return !receiptOnly && !state.cleared && !state.blocked && details.projectId === state.projectId
      && details.packageName === PUSH_PACKAGE && typeof details.pairCode === "string"
      && timingSafeEqual(Buffer.from(ownerHash(pairCode)), Buffer.from(ownerHash(details.pairCode)));
  }

  function pair(uid: string, details: Parameters<typeof goodPair>[0]) {
    if (!goodPair(details) || (state.ownerHash && !isOwner(uid))) return false;
    state.ownerHash = ownerHash(uid);
    persist(state);
    return true;
  }

  function permit(uid: string) {
    if (!isOwner(uid) || receiptOnly || state.blocked || state.confirmed || state.registration.length >= limits.registration) return false;
    if (registrationPermitAt !== undefined && now() - registrationPermitAt < minute) return false;
    state.registration.push(now());
    persist(state);
    registrationPermitAt = now();
    return true;
  }

  function abandonPermit(uid: string) {
    if (!isOwner(uid)) return false;
    registrationPermitAt = undefined;
    return true;
  }

  function register(uid: string, expoToken: unknown) {
    if (!isOwner(uid) || receiptOnly || registrationPermitAt === undefined || now() - registrationPermitAt >= minute || state.blocked || state.confirmed) return undefined;
    registrationPermitAt = undefined;
    if (!isExpoToken(expoToken)) return undefined;
    const digest = pushDigest(expoToken);
    state.targetDigest = digest;
    persist(state);
    currentToken = expoToken;
    return digest;
  }

  function confirm(uid: string, digest: unknown) {
    if (!isOwner(uid) || state.blocked || receiptOnly || !currentToken || digest !== state.targetDigest) return false;
    state.confirmed = true;
    persist(state);
    return true;
  }

  function observe(uid: string, eventId: unknown, phase: unknown) {
    if (!isOwner(uid) || !isPushUuid(eventId)) return null;
    const event = state.events.find(item => item.eventId === eventId);
    if (!event || event.tokenDigest !== state.targetDigest || caseObservation[event.scenario] !== phase
      || now() > event.send.at + 24 * hour || !["DISPATCHING", "TICKET_ACCEPTED", "UNKNOWN"].includes(event.send.status)) return null;
    if (event.observation) return { acknowledged: true, first: false };
    event.observation = { phase: caseObservation[event.scenario], at: now() };
    persist(state);
    return { acknowledged: true, first: true };
  }

  function clear(uid: string) {
    if (state.ownerHash !== ownerHash(uid) || operatorBusy) return null;
    state.cleared = true;
    state.confirmed = false;
    currentToken = undefined;
    registrationPermitAt = undefined;
    persist(state);
    return state.events.map(event => event.eventId);
  }

  function finish(attempt: Attempt, result: TransportResult) {
    const { status, code, http, retryAfterSeconds } = result;
    Object.assign(attempt, { status, code, http, retryAfterSeconds, completedAt: now(), latencyMs: now() - attempt.at });
    if (["CONFIG_BLOCKED", "INVALID_TOKEN", "RATE_LIMITED", "TRANSIENT"].includes(status)) {
      state.blocked = true;
      currentToken = undefined;
    }
  }

  async function send(scenario: string, digest: string) {
    if (operatorBusy || state.blocked || receiptOnly || state.cleared || !currentToken || !state.confirmed
      || digest !== state.targetDigest || state.events.length >= limits.sends) return "SEND_BLOCKED";
    const expected = EVENT_CASES[state.events.length];
    if (scenario !== expected || state.events.some(event => event.send.status !== "TICKET_ACCEPTED" || !event.observation)) {
      return "CASE_NOT_READY";
    }
    const eventId = newEventId();
    if (!isPushUuid(eventId) || state.events.some(event => event.eventId === eventId)) return "EVENT_UUID_INVALID";
    const event: PushEvent = {
      eventId, scenario: expected, tokenDigest: digest, send: { at: now(), status: "DISPATCHING" }, receipt: [],
    };
    operatorBusy = true;
    state.events.push(event);
    try {
      persist(state);
      const result = await transport.send(currentToken, eventId);
      finish(event.send, result);
      if (result.status === "TICKET_ACCEPTED" && result.ticketId) event.ticketId = result.ticketId;
      if (result.status !== "TICKET_ACCEPTED" || !event.ticketId) state.blocked = true;
      persist(state);
      return event.send.status;
    } finally {
      operatorBusy = false;
    }
  }

  async function receipt(scenario: string) {
    if (operatorBusy) return "RECEIPT_BLOCKED";
    const event = state.events.find(item => item.scenario === scenario);
    const next = event && receiptTime(event, Boolean(event.ticketId), now());
    if (!event?.ticketId || next === undefined || now() < next || status().usage.receipts >= limits.receipts
      || state.events.some(item => [item.send, ...item.receipt].some(attempt => attempt.status === "CONFIG_BLOCKED"))) {
      return "RECEIPT_NOT_DUE";
    }
    const attempt: Attempt = { at: now(), status: "DISPATCHING" };
    operatorBusy = true;
    event.receipt.push(attempt);
    try {
      persist(state);
      const result = await transport.receipt(event.ticketId);
      finish(attempt, result);
      persist(state);
      return attempt.status;
    } finally {
      operatorBusy = false;
    }
  }

  return { status, goodPair, pair, isOwner, permit, abandonPermit, register, confirm, observe, clear, send, receipt };
}
