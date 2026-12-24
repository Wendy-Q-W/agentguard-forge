import { z } from "zod";
import { ClassificationSchema, DestinationSchema, Digest, Id, IdList, Sequence, Timestamp } from "./common";

export const DerivedDataFlowContextSchema = z.strictObject({
  sourceClassification: ClassificationSchema,
  argumentClassifications: z.record(Id, ClassificationSchema),
  containsConfidential: z.boolean(),
  destination: DestinationSchema,
  sanitized: z.boolean(),
  provenanceIds: IdList,
});
export type DerivedDataFlowContext = z.infer<typeof DerivedDataFlowContextSchema>;

export const ProposalBase = z.strictObject({
  id: Id,
  seq: Sequence,
  toolName: Id,
  proposedAt: Timestamp,
  dataFlow: DerivedDataFlowContextSchema,
});

export const RedactedArgsSchema = z.record(Id, z.string().max(256))
  .refine((args) => Object.keys(args).length <= 8);
export const NormalizedProposalSchema = ProposalBase.extend({
  argsRedacted: RedactedArgsSchema,
  argsHash: Digest,
});
export type NormalizedProposal = z.infer<typeof NormalizedProposalSchema>;
