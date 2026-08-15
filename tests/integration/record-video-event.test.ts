import { afterEach, describe, expect, it } from "vitest";
import {
  recordVideoSent,
  recordVideoViewed,
} from "../../src/server/db/video-event";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

async function createSequence() {
  const company = await prisma.company.create({
    data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
  });
  return prisma.outreachSequence.create({
    data: {
      companyId: company.id,
      sequenceNumber: 1,
      currentStage: "VERNETZT",
      startedAt: new Date(),
    },
  });
}

describe("recordVideoSent", () => {
  afterEach(async () => {
    await resetDb(
      "PipelineStageChange",
      "VideoEvent",
      "OutreachSequence",
      "Company",
    );
  });

  it("creates a VideoEvent and advances the stage to VIDEO_RAUS", async () => {
    const sequence = await createSequence();
    const sentAt = new Date("2026-08-14");

    const updated = await recordVideoSent(
      sequence.id,
      "Servicetechniker HLK",
      "https://loom.com/share/abc123",
      sentAt,
      "LINKEDIN",
    );

    expect(updated.currentStage).toBe("VIDEO_RAUS");

    const videoEvent = await prisma.videoEvent.findUniqueOrThrow({
      where: { sequenceId: sequence.id },
    });
    expect(videoEvent.hook).toBe("Servicetechniker HLK");
    expect(videoEvent.loomUrl).toBe("https://loom.com/share/abc123");
    expect(videoEvent.sentAt.getTime()).toBe(sentAt.getTime());
    expect(videoEvent.channel).toBe("LINKEDIN");
    expect(videoEvent.viewed).toBe(false);
  });
});

describe("recordVideoViewed", () => {
  afterEach(async () => {
    await resetDb(
      "PipelineStageChange",
      "VideoEvent",
      "OutreachSequence",
      "Company",
    );
  });

  it("sets viewed=true and viewDurationSeconds without changing the stage", async () => {
    const sequence = await createSequence();
    await recordVideoSent(
      sequence.id,
      "Servicetechniker HLK",
      "https://loom.com/share/abc123",
      new Date("2026-08-14"),
      "LINKEDIN",
    );

    const videoEvent = await recordVideoViewed(sequence.id, 47);

    expect(videoEvent.viewed).toBe(true);
    expect(videoEvent.viewDurationSeconds).toBe(47);

    const unchanged = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(unchanged.currentStage).toBe("VIDEO_RAUS");
  });
});
