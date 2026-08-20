import type { Channel, FollowUpNumber } from "../../generated/prisma/enums";
import type { FollowUpModel } from "../../generated/prisma/models/FollowUp";
import { prisma } from "./client";

const FU1_DUE_DAYS = 4;
const FU2_DUE_DAYS = 10;

/** One row of {@link getDueFollowUps} (contracts/server-actions.md `/follow-ups`). */
export type DueFollowUp = {
  sequenceId: string;
  companyId: string;
  companyName: string;
  followUpNumber: FollowUpNumber;
  videoSentAt: Date;
  /** Active contact of the company; `null` if none is set. */
  contactName: string | null;
  /** Longest-running posting - the one the messages are written about. */
  vacancyTitle: string | null;
  /** Channel the video went out on; the follow-up uses the same one. */
  channel: Channel;
};

function daysBetween(from: Date, to: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.floor((to.getTime() - from.getTime()) / msPerDay);
}

/**
 * Lists sequences due for a follow-up on `onDate` (FR-009): active
 * (`isActive = true`), not yet responded (`respondedAt IS NULL`), with a
 * VideoEvent. Due for FU1 when >= 4 days since the video was sent and FU1
 * doesn't exist yet; due for FU2 when >= 10 days since send, FU1 exists, and
 * FU2 doesn't yet (research.md contract).
 */
export async function getDueFollowUps(onDate: Date): Promise<DueFollowUp[]> {
  const sequences = await prisma.outreachSequence.findMany({
    where: { isActive: true, respondedAt: null, videoEvent: { isNot: null } },
    include: {
      company: {
        select: {
          id: true,
          name: true,
          contacts: { where: { isActive: true }, select: { name: true } },
          vacancies: {
            select: { title: true },
            orderBy: { onlineSince: "asc" },
            take: 1,
          },
        },
      },
      videoEvent: true,
      followUps: true,
    },
  });

  const due: DueFollowUp[] = [];

  for (const sequence of sequences) {
    const videoEvent = sequence.videoEvent;
    if (!videoEvent) continue;

    const daysSinceSent = daysBetween(videoEvent.sentAt, onDate);
    const hasFu1 = sequence.followUps.some((f) => f.followUpNumber === "FU1");
    const hasFu2 = sequence.followUps.some((f) => f.followUpNumber === "FU2");

    let followUpNumber: FollowUpNumber | null = null;
    if (!hasFu1 && daysSinceSent >= FU1_DUE_DAYS) {
      followUpNumber = "FU1";
    } else if (hasFu1 && !hasFu2 && daysSinceSent >= FU2_DUE_DAYS) {
      followUpNumber = "FU2";
    }

    if (followUpNumber) {
      due.push({
        sequenceId: sequence.id,
        companyId: sequence.company.id,
        companyName: sequence.company.name,
        followUpNumber,
        videoSentAt: videoEvent.sentAt,
        contactName: sequence.company.contacts[0]?.name ?? null,
        vacancyTitle: sequence.company.vacancies[0]?.title ?? null,
        channel: videoEvent.channel,
      });
    }
  }

  return due;
}

/**
 * Records that a follow-up (FU1/FU2) was sent (FR-010). Plain create - the
 * `(sequenceId, followUpNumber)` unique constraint is the only invariant,
 * already enforced by Postgres. No stage change.
 */
export async function recordFollowUp(
  sequenceId: string,
  followUpNumber: FollowUpNumber,
  sentAt: Date,
  channel: Channel,
): Promise<FollowUpModel> {
  return prisma.followUp.create({
    data: { sequenceId, followUpNumber, sentAt, channel },
  });
}
