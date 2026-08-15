import { afterEach, describe, expect, it } from "vitest";
import { countContactAttempts } from "../../src/server/db/outreach-sequence";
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

describe("countContactAttempts", () => {
  afterEach(async () => {
    await resetDb(
      "FollowUp",
      "VideoEvent",
      "ConnectionRequest",
      "OutreachSequence",
      "Company",
    );
  });

  it("counts 0 to 4 as ConnectionRequest/VideoEvent/FollowUp×2 are added", async () => {
    const sequence = await createSequence();
    expect(await countContactAttempts(sequence.id)).toBe(0);

    await prisma.connectionRequest.create({
      data: { sequenceId: sequence.id, requestedAt: new Date() },
    });
    expect(await countContactAttempts(sequence.id)).toBe(1);

    await prisma.videoEvent.create({
      data: {
        sequenceId: sequence.id,
        hook: "H",
        loomUrl: "https://loom.com/share/1",
        sentAt: new Date(),
        channel: "LINKEDIN",
      },
    });
    expect(await countContactAttempts(sequence.id)).toBe(2);

    await prisma.followUp.create({
      data: {
        sequenceId: sequence.id,
        followUpNumber: "FU1",
        sentAt: new Date(),
        channel: "LINKEDIN",
      },
    });
    expect(await countContactAttempts(sequence.id)).toBe(3);

    await prisma.followUp.create({
      data: {
        sequenceId: sequence.id,
        followUpNumber: "FU2",
        sentAt: new Date(),
        channel: "EMAIL",
      },
    });
    expect(await countContactAttempts(sequence.id)).toBe(4);
  });
});
