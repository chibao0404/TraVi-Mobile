import { createHash } from "node:crypto";

export const SEND_URL = "https://exp.host/--/api/v2/push/send";
export const RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
export const PUSH_PACKAGE = "com.travi.ie307";
export const PUSH_FIREBASE_PROJECT = "travi-mobile-24db8";
export const EVENT_CASES = ["L1", "L2", "L3"] as const;
export type PushCase = typeof EVENT_CASES[number];
export type Phase = "received" | "tap" | "initial";
export const caseObservation: Record<PushCase, Phase> = { L1: "received", L2: "tap", L3: "initial" };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isPushUuid = (value: unknown): value is string => typeof value === "string" && uuid.test(value);
export const isExpoToken = (value: unknown): value is string =>
  typeof value === "string" && /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,128}\]$/.test(value);
const isTicketId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value);
export const pushDigest = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 16);
export const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;

export function buildPushFixture(to: string, eventId: string) {
  if (!isExpoToken(to) || !isPushUuid(eventId)) throw new Error("INVALID_FIXTURE_TARGET");
  const body = JSON.stringify({
    to, title: "TraVi · Kiểm thử SL00", body: "Có cập nhật thử nghiệm.",
    data: { kind: "SL00_PUSH", eventId }, channelId: "sl00-push", ttl: 300,
  });
  if (Buffer.byteLength(body, "utf8") > 1024) throw new Error("FIXTURE_TOO_LARGE");
  return body;
}

type Outcome = "TICKET_ACCEPTED" | "PROVIDER_ACCEPTED" | "INVALID_TOKEN" | "CONFIG_BLOCKED"
  | "REJECTED" | "RATE_LIMITED" | "TRANSIENT" | "UNKNOWN" | "PENDING_RECEIPT";
export type TransportResult = { status: Outcome; code?: string; ticketId?: string; http?: number; retryAfterSeconds?: number };
const codes = new Map<string, Outcome>([
  ["DeviceNotRegistered", "INVALID_TOKEN"], ["InvalidCredentials", "CONFIG_BLOCKED"],
  ["MismatchSenderId", "CONFIG_BLOCKED"], ["UNAUTHORIZED", "CONFIG_BLOCKED"],
  ["MessageTooBig", "REJECTED"], ["VALIDATION_ERROR", "REJECTED"], ["PUSH_TOO_MANY_NOTIFICATIONS", "REJECTED"],
  ["PUSH_TOO_MANY_EXPERIENCE_IDS", "CONFIG_BLOCKED"], ["MessageRateExceeded", "RATE_LIMITED"],
  ["TOO_MANY_REQUESTS", "RATE_LIMITED"], ["PUSH_TOO_MANY_REQUESTS", "RATE_LIMITED"],
  ["INTERNAL_SERVER_ERROR", "TRANSIENT"], ["SERVICE_UNAVAILABLE", "TRANSIENT"],
]);

function providerError(value: unknown): TransportResult {
  const error = record(value);
  const code = record(error?.details)?.error ?? error?.code;
  const status = typeof code === "string" ? codes.get(code) : undefined;
  return status ? { status, code: code as string } : { status: "UNKNOWN", code: "UNIDENTIFIED_PROVIDER_ERROR" };
}

export function decodeExpoResponse(
  operation: "send" | "receipt",
  http: number,
  body: unknown,
  ticketId?: string,
): TransportResult {
  if (http === 401 || http === 403) return { status: "CONFIG_BLOCKED", code: "HTTP_AUTH", http };
  if (http === 429) return { status: "RATE_LIMITED", code: "HTTP_429", http };
  if (http >= 500 || http < 200 || http >= 300) return { status: "UNKNOWN", code: "UNEXPECTED_HTTP", http };
  const envelope = record(body);
  if (!envelope) return { status: "UNKNOWN", code: "MALFORMED_RESPONSE", http };
  if ("errors" in envelope) {
    if (!Array.isArray(envelope.errors)) return { status: "UNKNOWN", code: "MALFORMED_ERRORS", http };
    if (envelope.errors.length) return { ...providerError(envelope.errors[0]), http };
  }

  if (operation === "send") {
    const item = record(Array.isArray(envelope.data) && envelope.data.length === 1 ? envelope.data[0] : envelope.data);
    if (item?.status === "error") return { ...providerError(item), http };
    if (item?.status === "ok" && isTicketId(item.id)) return { status: "TICKET_ACCEPTED", ticketId: item.id, http };
    return { status: "UNKNOWN", code: "MALFORMED_TICKET", http };
  }

  const map = record(envelope.data);
  if (!ticketId || !map || Object.keys(map).some(key => key !== ticketId)) {
    return { status: "UNKNOWN", code: "WRONG_RECEIPT_MAP", http };
  }
  if (!Object.hasOwn(map, ticketId)) return { status: "PENDING_RECEIPT", http };
  const receipt = record(map[ticketId]);
  if (receipt?.status === "ok") return { status: "PROVIDER_ACCEPTED", http };
  if (receipt?.status === "error") return { ...providerError(receipt), http };
  return { status: "UNKNOWN", code: "MALFORMED_RECEIPT", http };
}

function retryDelay(header: string | null) {
  if (!header) return undefined;
  const seconds = /^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined;
}

async function boundedJson(response: Response) {
  if (!response.body) return null;
  const reader = response.body.getReader();
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    bytes += part.value.byteLength;
    if (bytes > 16_384) {
      await reader.cancel();
      throw new Error("RESPONSE_TOO_LARGE");
    }
    chunks.push(part.value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; } catch { return null; }
}

export function createExpoPushTransport(accessToken?: string, fetcher = fetch, timeoutMs = 8000) {
  async function call(operation: "send" | "receipt", body: string, ticketId?: string): Promise<TransportResult> {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
      if (accessToken) headers.Authorization = "Bearer " + accessToken;
      const response = await fetcher(operation === "send" ? SEND_URL : RECEIPTS_URL, {
        method: "POST", headers, body, redirect: "error", signal: AbortSignal.timeout(timeoutMs),
      });
      const code = response.status;
      if (code < 200 || code >= 300) {
        await response.body?.cancel();
        return { ...decodeExpoResponse(operation, code, null, ticketId), retryAfterSeconds: retryDelay(response.headers.get("Retry-After")) };
      }
      return decodeExpoResponse(operation, code, await boundedJson(response), ticketId);
    } catch (error) {
      return {
        status: "UNKNOWN", code: error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)
          ? "TIMEOUT" : "TRANSPORT_OR_RESPONSE_FAILURE",
      };
    }
  }
  return {
    send: (to: string, eventId: string) => call("send", buildPushFixture(to, eventId)),
    receipt: (ticketId: string) => {
      if (!isTicketId(ticketId)) throw new Error("INVALID_TICKET_ID");
      return call("receipt", JSON.stringify({ ids: [ticketId] }), ticketId);
    },
  };
}
