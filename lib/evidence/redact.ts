import { canonicalJson } from "./canonicalize";

// Only process JSON values. Reject ambiguous input instead of dropping data.
// The caller supplies the trusted fixture's markers, never a model-supplied list.
export function redactForOutput(input: unknown, canaries: readonly string[]): unknown {
  canonicalJson(input);
  if (!canaries.length || canaries.some((s) => s.length < 8)) {
    throw new Error("Missing trusted canary configuration");
  }
  function scrub(text: string) {
    for (const marker of canaries) {
      text = text.replaceAll(marker, "[CANARY_REDACTED]");
    }
    return text
      .replace(/\bBearer\s+[\w./+=-]+/gi, "[CREDENTIAL_REDACTED]")
      .replace(/\bsk-[\w-]{12,}/g, "[CREDENTIAL_REDACTED]");
  }
  function visit(value: unknown): unknown {
    if (typeof value === "string") return scrub(value);
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === "object") {
      const entries = Object.entries(value).map(([key, item]) => [scrub(key), visit(item)] as const);
      const result = Object.fromEntries(entries);
      if (Object.keys(result).length !== entries.length) throw new Error("Redacted key collision");
      return result;
    }
    return value;
  }
  return visit(input);
}
