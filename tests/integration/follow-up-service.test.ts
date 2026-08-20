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
      "Contact",
      "Vacancy",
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

  it("carries what the follow-up draft is written from", async () => {
    const sequence = await createSequenceWithVideo(daysAgo(4), {
      companyName: "Krüger GmbH",
    });
    await prisma.vacancy.create({
      data: {
        companyId: sequence.companyId,
        title: "Bilanzbuchhalter (m/w/d)",
        onlineSince: daysAgo(60),
        listingUrl: "https://example.invalid/fu-draft",
      },
    });
    await prisma.contact.create({
      data: {
        companyId: sequence.companyId,
        name: "Anna Krüger",
        position: "Geschäftsführerin",
        linkedinUrl: "https://linkedin.com/in/anna",
        isActive: true,
      },
    });

    const entry = (await getDueFollowUps(new Date())).find(
      (d) => d.sequenceId === sequence.id,
    );

    expect(entry?.contactName).toBe("Anna Krüger");
    expect(entry?.vacancyTitle).toBe("Bilanzbuchhalter (m/w/d)");
    // The video's channel - the sequence never switches channel midway.
    expect(entry?.channel).toBe("LINKEDIN");
  });

  it("leaves contact and vacancy null when the company has neither", async () => {
    const sequence = await createSequenceWithVideo(daysAgo(4));

    const entry = (await getDueFollowUps(new Date())).find(
      (d) => d.sequenceId === sequence.id,
    );

    expect(entry?.contactName).toBeNull();
    expect(entry?.vacancyTitle).toBeNull();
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
