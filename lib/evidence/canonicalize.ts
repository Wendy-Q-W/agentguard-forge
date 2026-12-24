export const CANONICALIZATION_VERSION = "agf-cjson-v1";

// This is a local Node format. Write keys directly so integer-like names
// retain UTF-16 order instead of reverting to JS enumeration order.
export function canonicalJson(input: unknown): string {
  const ancestors = new Set<object>();

  function encode(value: unknown): string {
    if (value === null || typeof value === "boolean" || typeof value === "string") {
      return JSON.stringify(value);
    }
    if (typeof value === "number" && Number.isFinite(value) && !Object.is(value, -0)) {
      return JSON.stringify(value);
    }
    if (typeof value !== "object") throw new TypeError("Non-canonical JSON value");
    if (ancestors.has(value)) throw new TypeError("Cyclic input");
    ancestors.add(value);

    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if (array ? prototype !== Array.prototype : prototype !== null && prototype !== Object.prototype) {
      throw new TypeError("Expected plain JSON data");
    }
    const keys = Object.keys(value);
    if (Reflect.ownKeys(value).length !== keys.length + Number(array)) {
      throw new TypeError("Hidden or symbol property");
    }
    const read = (key: string) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !("value" in descriptor)) throw new TypeError("Accessor property");
      return encode(descriptor.value);
    };
    let result: string;
    if (array) {
      if (keys.length !== value.length || keys.some((key, i) => key !== String(i))) {
        throw new TypeError("Sparse or extended array");
      }
      result = "[" + keys.map(read).join(",") + "]";
    } else {
      result = "{" + keys.sort().map((key) => JSON.stringify(key) + ":" + read(key)).join(",") + "}";
    }
    ancestors.delete(value);
    return result;
  }
  return encode(input);
}
