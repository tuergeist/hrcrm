import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("OutreachSequence", () => {
  afterEach(async () => {
    await resetDb("OutreachSequence", "Company");
  });

  it("(companyId, sequenceNumber) is unique", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        startedAt: new Date(),
        isActive: false,
      },
    });

    await expect(
      prisma.outreachSequence.create({
        data: {
          companyId: company.id,
          sequenceNumber: 1,
          currentStage: "RECHERCHIERT",
          startedAt: new Date(),
          isActive: false,
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects a second active sequence for the same company", async () => {
    const company = await prisma.company.create({
      data: { name: "Beta AG", location: "München", source: "BA" },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        startedAt: new Date(),
      },
    });

    await expect(
      prisma.outreachSequence.create({
        data: {
          companyId: company.id,
          sequenceNumber: 2,
          currentStage: "RECHERCHIERT",
          startedAt: new Date(),
        },
      }),
    ).rejects.toThrow();
  });
});
