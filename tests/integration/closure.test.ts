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
      currentStage: "ANGEBOT",
      startedAt: new Date(),
    },
  });
}

describe("Closure", () => {
  afterEach(async () => {
    await resetDb("Closure", "OutreachSequence", "Company");
  });

  it("sequenceId is unique (1:1)", async () => {
    const sequence = await createSequence();
    await prisma.closure.create({
      data: { sequenceId: sequence.id, result: "TERMIN", closedAt: new Date() },
    });

    await expect(
      prisma.closure.create({
        data: {
          sequenceId: sequence.id,
          result: "TERMIN",
          closedAt: new Date(),
        },
      }),
    ).rejects.toThrow();
  });
});
