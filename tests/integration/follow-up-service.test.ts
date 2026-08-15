import { afterEach, describe, expect, it } from "vitest";
import {
  getDueFollowUps,
  recordFollowUp,
} from "../../src/server/db/follow-up";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

async function createSequenceWithVideo(
  sentAt: Date,
  opts: { responded?: boolean; companyName?: string } = {},
) {
  const company = await prisma.company.create({
    data: {
      name: opts.companyName ?? "Acme GmbH",
      location: "Berlin",
      source: "BA",
    },
  });
  const sequence = await prisma.outreachSequence.create({
    data: {
      companyId: company.id,
      sequenceNumber: 1,
      currentStage: "VIDEO_RAUS",
      startedAt: new Date(),
      respondedAt: opts.responded ? new Date() : null,
    },
  });
  await prisma.videoEvent.create({
    data: {
      sequenceId: sequence.id,
      hook: "Hook",
      loomUrl: "https://loom.com/share/x",
      sentAt,
      channel: "LINKEDIN",
    },
  });
  return sequence;
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

describe("getDueFollowUps", () => {
  afterEach(async () => {
    await resetDb(
      "FollowUp",
      "VideoEvent",
      "OutreachSequence",
      "Company",
    );
  });

  it("is due for FU1 when the video was sent >= 4 days ago and FU1 doesn't exist yet", async () => {
    const sequence = await createSequenceWithVideo(daysAgo(4));

    const due = await getDueFollowUps(new Date());

    expect(due.map((d) => d.sequenceId)).toContain(sequence.id);
    expect(due.find((d) => d.sequenceId === sequence.id)?.followUpNumber).toBe(
      "FU1",
    );
  });

  it("is not due before 4 days", async () => {
    await createSequenceWithVideo(daysAgo(2));

    const due = await getDueFollowUps(new Date());

    expect(due).toHaveLength(0);
  });

  it("is due for FU2 when >= 10 days since send, FU1 exists, FU2 doesn't", async () => {
    const sequence = await createSequenceWithVideo(daysAgo(10));
    await recordFollowUp(sequence.id, "FU1", daysAgo(4), "LINKEDIN");

    const due = await getDueFollowUps(new Date());

    expect(due.map((d) => d.sequenceId)).toContain(sequence.id);
    expect(due.find((d) => d.sequenceId === sequence.id)?.followUpNumber).toBe(
      "FU2",
    );
  });

  it("excludes sequences with a response", async () => {
    await createSequenceWithVideo(daysAgo(4), { responded: true });

    const due = await getDueFollowUps(new Date());

    expect(due).toHaveLength(0);
  });

  it("excludes sequences where both FU1 and FU2 are already recorded", async () => {
    const sequence = await createSequenceWithVideo(daysAgo(10));
    await recordFollowUp(sequence.id, "FU1", daysAgo(4), "LINKEDIN");
    await recordFollowUp(sequence.id, "FU2", new Date(), "LINKEDIN");

    const due = await getDueFollowUps(new Date());

    expect(due).toHaveLength(0);
  });
});

describe("recordFollowUp", () => {
  afterEach(async () => {
    await resetDb(
      "FollowUp",
      "VideoEvent",
      "OutreachSequence",
      "Company",
    );
  });

  it("creates a FollowUp row without changing the sequence's stage", async () => {
    const sequence = await createSequenceWithVideo(daysAgo(4));

    const followUp = await recordFollowUp(
      sequence.id,
      "FU1",
      new Date(),
      "LINKEDIN",
    );

    expect(followUp.sequenceId).toBe(sequence.id);
    expect(followUp.followUpNumber).toBe("FU1");

    const unchanged = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(unchanged.currentStage).toBe("VIDEO_RAUS");
  });

  it("rejects a duplicate (sequenceId, followUpNumber)", async () => {
    const sequence = await createSequenceWithVideo(daysAgo(4));
    await recordFollowUp(sequence.id, "FU1", new Date(), "LINKEDIN");

    await expect(
      recordFollowUp(sequence.id, "FU1", new Date(), "LINKEDIN"),
    ).rejects.toThrow();
  });
});
