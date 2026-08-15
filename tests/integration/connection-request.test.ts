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
      currentStage: "ANGEFRAGT",
      startedAt: new Date(),
    },
  });
}

describe("ConnectionRequest", () => {
  afterEach(async () => {
    await resetDb("ConnectionRequest", "OutreachSequence", "Company");
  });

  it("defaults channel to LINKEDIN", async () => {
    const sequence = await createSequence();

    const cr = await prisma.connectionRequest.create({
      data: { sequenceId: sequence.id, requestedAt: new Date() },
    });

    expect(cr.channel).toBe("LINKEDIN");
  });

  it("sequenceId is unique (1:1)", async () => {
    const sequence = await createSequence();
    await prisma.connectionRequest.create({
      data: { sequenceId: sequence.id, requestedAt: new Date() },
    });

    await expect(
      prisma.connectionRequest.create({
        data: { sequenceId: sequence.id, requestedAt: new Date() },
      }),
    ).rejects.toThrow();
  });
});
