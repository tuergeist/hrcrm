import type { Channel, PipelineStage } from "../../generated/prisma/enums";
import type { ContactModel } from "../../generated/prisma/models/Contact";
import type { OutreachSequenceModel } from "../../generated/prisma/models/OutreachSequence";
import { prisma } from "./client";

/**
 * Sets exactly one active contact per company (FR-003, research.md §10).
 * Does not touch OutreachSequence/currentStage - a contact change is
 * independent of pipeline status (contracts/service-layer.md).
 */
export async function setActiveContact(
  companyId: string,
  contactId: string,
): Promise<ContactModel> {
  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
  });
  if (!contact || contact.companyId !== companyId) {
    throw new Error(
      `setActiveContact: contact ${contactId} does not belong to company ${companyId}`,
    );
  }

  const [, updated] = await prisma.$transaction([
    prisma.contact.updateMany({
      where: { companyId, id: { not: contactId }, isActive: true },
      data: { isActive: false },
    }),
    prisma.contact.update({
      where: { id: contactId },
      data: { isActive: true },
    }),
  ]);

  return updated;
}

/**
 * Advances a sequence to `stage`, inserting a PipelineStageChange audit row
 * and updating the denormalized `currentStage` in one transaction
 * (research.md §7 - this is the single sanctioned write path for
 * `currentStage`). Rejects a closed (isActive=false) sequence. Does not
 * enforce forward-only order - a correction is allowed, the history log is
 * the audit trail (contracts/service-layer.md).
 */
export async function advancePipelineStage(
  sequenceId: string,
  stage: PipelineStage,
  changedAt: Date = new Date(),
): Promise<OutreachSequenceModel> {
  const sequence = await prisma.outreachSequence.findUnique({
    where: { id: sequenceId },
  });
  if (!sequence || !sequence.isActive) {
    throw new Error(
      `advancePipelineStage: sequence ${sequenceId} is not active`,
    );
  }

  const [, updated] = await prisma.$transaction([
    prisma.pipelineStageChange.create({
      data: { sequenceId, stage, changedAt },
    }),
    prisma.outreachSequence.update({
      where: { id: sequenceId },
      data: { currentStage: stage },
    }),
  ]);

  return updated;
}

/**
 * Records that the contact responded, and advances the sequence to
 * IM_GESPRAECH via advancePipelineStage (contracts/service-layer.md).
 * Closure-reopening (FR-014, US4) is added by T042.
 */
export async function recordResponse(
  sequenceId: string,
  respondedAt: Date,
  channel: Channel,
): Promise<OutreachSequenceModel> {
  await prisma.outreachSequence.update({
    where: { id: sequenceId },
    data: { respondedAt, respondedVia: channel },
  });

  return advancePipelineStage(sequenceId, "IM_GESPRAECH", respondedAt);
}

/**
 * Counts how many of {ConnectionRequest, VideoEvent, FollowUp×2} exist for
 * the sequence (0-4) - read-only helper backing the "4 Kontakte" rule
 * (FR-013/SC-004). Does not enforce the limit itself.
 */
export async function countContactAttempts(
  sequenceId: string,
): Promise<number> {
  const [connectionRequest, videoEvent, followUpCount] = await Promise.all([
    prisma.connectionRequest.findUnique({ where: { sequenceId } }),
    prisma.videoEvent.findUnique({ where: { sequenceId } }),
    prisma.followUp.count({ where: { sequenceId } }),
  ]);

  return (connectionRequest ? 1 : 0) + (videoEvent ? 1 : 0) + followUpCount;
}
