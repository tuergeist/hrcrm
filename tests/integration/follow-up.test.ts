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

describe("FollowUp", () => {
  afterEach(async () => {
    await resetDb("FollowUp", "OutreachSequence", "Company");
  });

  it("allows one FU1 and one FU2 to coexist, rejects a duplicate FU1", async () => {
    const sequence = await createSequence();

    await prisma.followUp.create({
      data: {
        sequenceId: sequence.id,
        followUpNumber: "FU1",
        sentAt: new Date(),
        channel: "LINKEDIN",
      },
    });
    await prisma.followUp.create({
      data: {
        sequenceId: sequence.id,
        followUpNumber: "FU2",
        sentAt: new Date(),
        channel: "EMAIL",
      },
    });

    await expect(
      prisma.followUp.create({
        data: {
          sequenceId: sequence.id,
          followUpNumber: "FU1",
          sentAt: new Date(),
          channel: "LINKEDIN",
        },
      }),
    ).rejects.toThrow();
  });
});
