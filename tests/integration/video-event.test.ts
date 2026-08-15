import { afterEach, describe, expect, it } from "vitest";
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
      currentStage: "VIDEO_RAUS",
      startedAt: new Date(),
    },
  });
}

describe("VideoEvent", () => {
  afterEach(async () => {
    await resetDb("VideoEvent", "OutreachSequence", "Company");
  });

  it("defaults viewed to false", async () => {
    const sequence = await createSequence();

    const videoEvent = await prisma.videoEvent.create({
      data: {
        sequenceId: sequence.id,
        hook: "Neue Stelle im Vertrieb entdeckt",
        loomUrl: "https://loom.com/share/abc",
        sentAt: new Date(),
        channel: "LINKEDIN",
      },
    });

    expect(videoEvent.viewed).toBe(false);
  });

  it("sequenceId is unique (1:1)", async () => {
    const sequence = await createSequence();
    await prisma.videoEvent.create({
      data: {
        sequenceId: sequence.id,
        hook: "H1",
        loomUrl: "https://loom.com/share/1",
        sentAt: new Date(),
        channel: "LINKEDIN",
      },
    });

    await expect(
      prisma.videoEvent.create({
        data: {
          sequenceId: sequence.id,
          hook: "H2",
          loomUrl: "https://loom.com/share/2",
          sentAt: new Date(),
          channel: "LINKEDIN",
        },
      }),
    ).rejects.toThrow();
  });
});
