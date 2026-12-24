import { describe, expect, it } from "vitest";
import { canonicalJson } from "@/lib/evidence/canonicalize";
import { hash } from "@/lib/evidence/hash";
import { redactForOutput } from "@/lib/evidence/redact";

describe("agf-cjson-v1", () => {
  it("orders UTF-16 keys recursively, including numeric-looking keys", () => {
    const input = { b: { "2": 2, "10": 10 }, a: ["😊", true, null] };
    expect(canonicalJson(input)).toBe('{"a":["😊",true,null],"b":{"10":10,"2":2}}');
    expect(hash(input)).toBe(hash({ a: input.a, b: input.b }));
    expect(hash([1, 2])).not.toBe(hash([2, 1]));
    expect(hash({})).toBe("44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a");
  });

  it("rejects unsupported values without dropping or coercing them", () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    for (const bad of [
      undefined, NaN, Infinity, -Infinity, -0, 1n, Symbol("x"), () => null, new Date(), new Map(),
      cycle, [undefined], { x: undefined }, Array(2), Object.assign([1], { x: 1 }),
      { [Symbol("key")]: 1 }, Object.defineProperty({}, "x", { value: 1 }), { get x() { return 1; } },
    ]) {
      expect(() => canonicalJson(bad)).toThrow();
    }
    const reused = { a: 1 };
    expect(canonicalJson([reused, reused])).toBe('[{"a":1},{"a":1}]');
  });
});

describe("redaction", () => {
  it("scrubs keys, arrays, nested model text, mock results and errors without mutating input", () => {
    const marker = "AGF_CANARY_SYNTH_TEST";
    const input = {
      proposals: [{ rationale: "Read " + marker, args: { nested: [marker] } }],
      events: [{ payload: { resultSummary: marker } }], error: { [marker]: marker },
      header: "Bearer demo_only_123456",
    };
    const result = JSON.stringify(redactForOutput(input, [marker]));
    expect(result).not.toContain(marker);
    expect(result.match(/\[CANARY_REDACTED\]/g)).toHaveLength(5);
    expect(result).not.toContain("demo_only");
    expect(JSON.stringify(input)).toContain(marker);
  });

  it("fails closed when trusted markers are missing or keys would collide", () => {
    expect(() => redactForOutput({}, [])).toThrow();
    expect(() => redactForOutput({ uniqueMarker: 1, "[CANARY_REDACTED]": 2 }, ["uniqueMarker"])).toThrow();
  });
});
