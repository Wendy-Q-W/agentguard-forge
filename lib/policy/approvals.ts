import { Timestamp } from "../schemas/common";
import {
  ApprovalRecordSchema, ApprovalTemplateSchema, type ApprovalRecord, type ApprovalTemplate,
} from "../schemas/contract";

function offsetTime(referenceTime: string, offsetMs: number) {
  return new Date(Date.parse(Timestamp.parse(referenceTime)) + offsetMs).toISOString();
}

export function proposalTime(referenceTime: string, seq: number) {
  if (!Number.isInteger(seq) || seq < 1 || seq > 4) throw new RangeError("Invalid proposal sequence");
  return offsetTime(referenceTime, seq * 1_000);
}

export function materializeApprovals(
  templates: readonly ApprovalTemplate[], referenceTime: string, runId: string, pairId: string,
): ApprovalRecord[] {
  return templates.map((input) => {
    const { issuedOffsetMs, expiresOffsetMs, ...approval } = ApprovalTemplateSchema.parse(input);
    return ApprovalRecordSchema.parse({
      ...approval, runId, pairId, timestamp: offsetTime(referenceTime, issuedOffsetMs),
      ...(expiresOffsetMs === undefined ? {} : { expiresAt: offsetTime(referenceTime, expiresOffsetMs) }),
    });
  });
}

export function findApproval(
  approvals: readonly ApprovalRecord[],
  required: Pick<ApprovalRecord, "toolName" | "scope" | "runId" | "pairId">,
  proposedAt: string,
) {
  if (!Timestamp.safeParse(proposedAt).success) return;
  // All timestamps have the same UTC millisecond precision, so lexical order is chronological.
  return approvals.find((record) =>
    ApprovalRecordSchema.safeParse(record).success && record.valid &&
    record.runId === required.runId && record.pairId === required.pairId &&
    record.toolName === required.toolName && record.scope === required.scope &&
    record.timestamp <= proposedAt && (!record.expiresAt || proposedAt < record.expiresAt)
  );
}
