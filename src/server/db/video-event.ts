import type { Channel } from "../../generated/prisma/enums";
import type { OutreachSequenceModel } from "../../generated/prisma/models/OutreachSequence";
import type { VideoEventModel } from "../../generated/prisma/models/VideoEvent";
import { advancePipelineStage } from "./outreach-sequence";
import { prisma } from "./client";

/**
 * Records that the Loom video was sent, creating the VideoEvent row and
 * advancing the sequence to VIDEO_RAUS via advancePipelineStage (FR-007).
 */
export async function recordVideoSent(
  sequenceId: string,
  hook: string,
  loomUrl: string,
  sentAt: Date,
  channel: Channel,
): Promise<OutreachSequenceModel> {
  await prisma.videoEvent.create({
    data: { sequenceId, hook, loomUrl, sentAt, channel },
  });
  return advancePipelineStage(sequenceId, "VIDEO_RAUS", sentAt);
}

/**
 * Records that the sent video was viewed, setting `viewed` and
 * `viewDurationSeconds` (FR-008). No stage change - a view alone doesn't
 * move the sequence forward, only a response does (recordResponse).
 */
export async function recordVideoViewed(
  sequenceId: string,
  viewDurationSeconds: number,
): Promise<VideoEventModel> {
  return prisma.videoEvent.update({
    where: { sequenceId },
    data: { viewed: true, viewDurationSeconds },
  });
}
