import { timingSafeEqual } from "node:crypto";
import { budget } from "@/lib/replay/protocol";
import { RequestFailure } from "./http";

export function checkDemoAccess(request: Request) {
  const expected = process.env.DEMO_ACCESS_CODE;
  if (!expected) return;
  const supplied = request.headers.get("x-demo-access-code") ?? "";
  const bytes = Buffer.from(expected);
  const candidate = Buffer.from(supplied);
  if (bytes.length > 256 || candidate.length !== bytes.length || !timingSafeEqual(bytes, candidate)) {
    throw new RequestFailure(403, "DEMO_ACCESS_DENIED");
  }
}

// Best-effort only. Different instances do not share this counter.
let windowStart = Number.NEGATIVE_INFINITY;
let requests = 0;
export function reserveLiveRequest() {
  const now = Date.now();
  if (now - windowStart >= 60_000) {
    windowStart = now;
    requests = 0;
  }
  if (requests >= 6) throw new RequestFailure(429, "LIVE_RATE_LIMIT");
  requests++;
}

// Include body reads and response generation. A stalled transport may ignore
// cancellation, so race the deadline and check elapsed time after synchronous work.
export async function withDeadline<T>(operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const end = performance.now() + budget.timeoutMs;
  const timeout = new RequestFailure(504, "LIVE_TIMEOUT");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(timeout);
      controller.abort();
    }, budget.timeoutMs);
  });
  try {
    const value = await Promise.race([operation(controller.signal), deadline]);
    if (performance.now() >= end) throw timeout;
    return value;
  } catch (error) {
    if (controller.signal.aborted || performance.now() >= end) throw timeout;
    throw error;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
