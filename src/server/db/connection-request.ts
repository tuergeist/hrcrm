import type { Channel } from "../../generated/prisma/enums";
import type { OutreachSequenceModel } from "../../generated/prisma/models/OutreachSequence";
import { advancePipelineStage } from "./outreach-sequence";
import { prisma } from "./client";

/**
 * Records that a Vernetzungsanfrage was sent, creating the ConnectionRequest
 * row and advancing the sequence to ANGEFRAGT via advancePipelineStage
 * (FR-006) - same "create the domain row, then call the single sanctioned
 * stage-change path" sequencing recordResponse uses (outreach-sequence.ts).
 */
export async function recordConnectionRequestSent(
  sequenceId: string,
  requestedAt: Date,
  channel: Channel,
): Promise<OutreachSequenceModel> {
  await prisma.connectionRequest.create({
    data: { sequenceId, requestedAt, channel },
  });
  return advancePipelineStage(sequenceId, "ANGEFRAGT", requestedAt);
}

/**
 * Records that a sent Vernetzungsanfrage was accepted, setting
 * `ConnectionRequest.acceptedAt` and advancing the sequence to VERNETZT via
 * advancePipelineStage (FR-006).
 */
export async function recordConnectionRequestAccepted(
  sequenceId: string,
  acceptedAt: Date,
): Promise<OutreachSequenceModel> {
  await prisma.connectionRequest.update({
    where: { sequenceId },
    data: { acceptedAt },
  });
  return advancePipelineStage(sequenceId, "VERNETZT", acceptedAt);
}
