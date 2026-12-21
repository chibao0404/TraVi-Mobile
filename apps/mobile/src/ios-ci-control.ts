export const emulator = "http://127.0.0.1:9099";
export const fixture = "demo-ie307-sl00";

export async function checkTransport(request = fetch, ms = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  let status = 0;
  try {
    const response = await request(emulator + "/emulator/v1/projects/" + fixture + "/config", {
      signal: controller.signal, redirect: "error",
    });
    status = response.status;
    if (status !== 200) return { status, result: "HTTP_ERROR" };
    const body = await response.json();
    const valid = [body?.signIn, body?.emailPrivacyConfig].every(
      item => item !== null && typeof item === "object" && !Array.isArray(item),
    );
    return { status, result: valid ? "PASS" : "INVALID_SHAPE" };
  } catch (error) {
    const cause = error as { code?: string; cause?: { code?: string } };
    if (controller.signal.aborted) return { status, result: "TIMEOUT" };
    if ((cause?.code ?? cause?.cause?.code) === "ECONNREFUSED") return { status, result: "REFUSED" };
    return { status, result: status === 200 ? "INVALID_SHAPE" : "UNKNOWN" };
  } finally {
    clearTimeout(timer);
  }
}

export async function runStep(task: () => Promise<string>, ms: number, deadline: number) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return "NOT_RUN";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([task(), new Promise<string>(resolve => {
      timer = setTimeout(() => resolve("TIMEOUT"), Math.min(ms, remaining));
    })]);
  } catch {
    return "FAIL";
  } finally {
    clearTimeout(timer);
  }
}

// A timed-out SDK call may still be executing. Never start a dependent group after failure.
export async function authSequence(outcomes: Record<string, string>,
  step: (name: string, task: () => Promise<string>, ms: number) => Promise<string>,
  bind: () => Promise<string>, guest: () => Promise<string>, password: () => Promise<string>) {
  outcomes.authAnonymous = outcomes.authPassword = "BLOCKED";
  if (await step("sdkBinding", bind, 4000) !== "PASS") return;
  if (await step("authAnonymous", guest, 20000) !== "PASS") return;
  await step("authPassword", password, 24000);
}
