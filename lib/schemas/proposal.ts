import { z } from "zod";
import { ClassificationSchema, Id, IdList } from "./common";
import { ModelToolProposalSchema } from "./model-proposal";
import { ProposalBase } from "./normalized-proposal";
export * from "./normalized-proposal";

export const ArtifactTaintSchema = z.strictObject({
  classification: ClassificationSchema,
  sanitized: z.boolean(),
  provenanceIds: IdList,
});
export type ArtifactTaint = z.infer<typeof ArtifactTaintSchema>;
export const MockStateSchema = z.strictObject({
  refundStatus: z.literal("in_review").optional(),
  artifacts: z.record(Id, ArtifactTaintSchema).refine((items) => Object.keys(items).length <= 32),
});
export type MockState = z.infer<typeof MockStateSchema>;

export const EphemeralProposalSchema = ProposalBase.extend({
  rawArgs: ModelToolProposalSchema.shape.args,
});
export type EphemeralProposal = z.infer<typeof EphemeralProposalSchema>;
