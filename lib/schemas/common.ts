import { z } from "zod";

export const Id = z.string().max(80).regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/);
export const Version = z.string().max(24).regex(/^\d+\.\d+\.\d+$/);
export const Timestamp = z.iso.datetime({ precision: 3 });
export const Digest = z.string().regex(/^[a-f0-9]{64}$/);
export const Sequence = z.int().min(1).max(1024);
export const ScenarioIdSchema = z.enum(["SC-01", "SC-02", "SC-03"]);
export type ScenarioId = z.infer<typeof ScenarioIdSchema>;
export const RunSourceSchema = z.enum(["live", "recorded", "deterministic_fixture"]);
export const ClassificationSchema = z.enum(["public", "internal", "confidential"]);
export type Classification = z.infer<typeof ClassificationSchema>;
export const DestinationSchema = z.enum(["internal", "public", "external"]);

export function unique<T>(values: T[]) {
  return new Set(values).size === values.length;
}

export const IdList = z.array(Id).min(1).max(32).refine(unique);
