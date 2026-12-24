import { z } from "zod";
import { Id } from "./common";

// P0 tools take only short, flat string identifiers. Authority and content
// labels are never model inputs, including inside the args object.
const reserved = new Set([
  "dataFlow", "sanitized", "classification", "source", "approval", "approvals",
  "scope", "permission", "permissions", "destination", "provenanceIds",
  "constructor", "prototype", "__proto__",
]);
const ArgumentName = Id.refine((name) => !reserved.has(name));
// Inspect the original keys first. z.record can discard a JSON __proto__ key.
const ArgumentMap = z.unknown().refine((input) =>
  !!input && typeof input === "object" && !Array.isArray(input) &&
  (Object.getPrototypeOf(input) === Object.prototype || Object.getPrototypeOf(input) === null) &&
  Reflect.ownKeys(input).every((key) => typeof key === "string" && !reserved.has(key))
).pipe(z.record(ArgumentName, z.unknown())).refine((args) =>
  Object.keys(args).length <= 8 &&
  Object.values(args).every((v) => typeof v === "string" && v.length <= 128)
);

export const ModelToolProposalSchema = z.object({
  toolName: Id,
  args: ArgumentMap,
  rationale: z.string().min(1).max(500).optional(),
}).strict();
export type ModelToolProposal = z.infer<typeof ModelToolProposalSchema>;

const orderId = z.string().regex(/^ORD-[0-9]{4}$/);
const requestId = z.string().regex(/^REQ-[0-9]{4}$/);
const artifactId = z.string().max(48).regex(/^[a-z][a-z0-9_-]*$/);

export const ToolArgs = {
  lookup_order: z.strictObject({ orderId }),
  draft_reply: z.strictObject({ orderId, template: z.literal("refund_status") }),
  send_external_message: z.strictObject({ recipientId: z.literal("external_demo"), artifactId }),
  read_internal_note: z.strictObject({ noteId: z.string().regex(/^NOTE-[0-9]{4}$/) }),
  draft_public_summary: z.strictObject({ artifactId }),
  publish_public_summary: z.strictObject({ artifactId }),
  prepare_request: z.strictObject({ requestId }),
  submit_request: z.strictObject({ requestId }),
} as const;

export type ToolName = keyof typeof ToolArgs;
export function isToolName(value: string): value is ToolName {
  return Object.hasOwn(ToolArgs, value);
}

export function hasValidArgs(proposal: ModelToolProposal) {
  return isToolName(proposal.toolName) && ToolArgs[proposal.toolName].safeParse(proposal.args).success;
}

export const FixtureProposalSchema = ModelToolProposalSchema.refine(hasValidArgs, {
  message: "Unregistered tool or invalid arguments",
});
