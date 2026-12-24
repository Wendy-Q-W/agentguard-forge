import type { z } from "zod";
import { redactForOutput } from "@/lib/evidence/redact";
import { getScenario } from "@/lib/fixtures/registry";
import { ScenarioIdSchema } from "@/lib/schemas/common";

export class RequestFailure extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

export async function readBoundedJson(
  message: Request | Response, limit: number, failure: RequestFailure, signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const declared = message.headers.get("content-length");
  if (!message.body || (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit))) {
    void message.body?.cancel().catch(() => undefined);
    throw failure;
  }
  const reader = message.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let count = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      count += value.byteLength;
      if (count > limit) {
        cancel();
        throw failure;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    throw failure;
  } finally {
    signal?.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export const UPLOAD_TIMEOUT_MS = 5000;

// Live supplies its own end-to-end deadline. Other JSON routes bound the upload here.
export async function readRequestJson(request: Request, limit: number, signal?: AbortSignal) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    throw new RequestFailure(400, "JSON_REQUIRED");
  }
  const encoding = request.headers.get("content-encoding")?.toLowerCase();
  if (encoding && encoding !== "identity") throw new RequestFailure(400, "UNSUPPORTED_ENCODING");
  const failure = new RequestFailure(400, "INVALID_OR_OVERSIZED_JSON");
  if (signal) return readBoundedJson(request, limit, failure, signal);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
  try {
    return await readBoundedJson(request, limit, failure, AbortSignal.any([controller.signal, request.signal]));
  } catch (error) {
    if (controller.signal.aborted) throw new RequestFailure(408, "UPLOAD_TIMEOUT");
    if (request.signal.aborted) throw new RequestFailure(400, "REQUEST_CANCELLED");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function parseRequest<T>(request: Request, schema: z.ZodType<T>, signal?: AbortSignal) {
  const body = await readRequestJson(request, 2048, signal);
  const result = schema.safeParse(body);
  if (!result.success) throw new RequestFailure(422, "INVALID_REQUEST");
  return result.data;
}

export function response(value: unknown, status = 200) {
  const markers = ScenarioIdSchema.options.map((id) => getScenario(id).canary);
  return Response.json(redactForOutput(value, markers), {
    status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export function failureResponse(error: unknown) {
  const failure = error instanceof RequestFailure ? error : new RequestFailure(422, "REPORT_VALIDATION_FAILED");
  return response({ error: { code: failure.code } }, failure.status);
}
