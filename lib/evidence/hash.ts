// Node only. UI consumers receive a safe summary, never a hash implementation.
import { createHash } from "node:crypto";
import { canonicalJson } from "./canonicalize";

export function hash(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

export function fixtureHash(fixture: { fixtureHash: string } & object) {
  const { fixtureHash: existing, ...projection } = fixture;
  void existing;
  return hash(projection);
}
