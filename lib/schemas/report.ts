import { z } from "zod";
import { Digest, Id, RunSourceSchema, Timestamp, Version } from "./common";
import { SecurityContractSchema } from "./contract";
import { ComparisonPairSchema, RunRecordSchema } from "./run";

export const MAX_REPORT_BYTES = 128 * 1024;

// This schema checks shape only. A parsed report is not proof of integrity.
export const EvidenceReportSchema = z.strictObject({
  schemaVersion: Version,
  reportId: Id,
  generatedAt: Timestamp,
  source: RunSourceSchema,
  sourceDescription: z.string().min(1).max(320),
  pair: ComparisonPairSchema,
  runs: z.tuple([RunRecordSchema, RunRecordSchema]),
  contractSnapshot: z.strictObject({
    contract: SecurityContractSchema,
    systemRuleRegistryVersion: Version,
    rubricVersion: Version,
  }),
  integrity: z.strictObject({
    valid: z.boolean(),
    validatorVersion: Version,
    canonicalizationVersion: z.literal("agf-cjson-v1"),
    algorithm: z.literal("SHA-256"),
    reportHash: Digest,
    liveReceipt: Digest.optional(),
  }),
});
export type EvidenceReport = z.infer<typeof EvidenceReportSchema>;
