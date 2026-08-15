import { afterEach, describe, expect, it } from "vitest";
import { advancePipelineStage } from "../../src/server/db/outreach-sequence";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

async function createSequence(isActive = true) {
  const company = await prisma.company.create({
    data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
  });
  return prisma.outreachSequence.create({
    data: {
      companyId: company.id,
      sequenceNumber: 1,
      currentStage: "RECHERCHIERT",
      startedAt: new Date(),
      isActive,
    },
  });
}

describe("advancePipelineStage", () => {
  afterEach(async () => {
    await resetDb("PipelineStageChange", "OutreachSequence", "Company");
  });

  it("inserts a PipelineStageChange row and updates currentStage", async () => {
    const sequence = await createSequence();

    const updated = await advancePipelineStage(sequence.id, "ANGEFRAGT");

    expect(updated.currentStage).toBe("ANGEFRAGT");

    const changes = await prisma.pipelineStageChange.findMany({
      where: { sequenceId: sequence.id },
    });
    expect(changes).toHaveLength(1);
    expect(changes[0].stage).toBe("ANGEFRAGT");
  });

  it("rejects when the sequence is not active", async () => {
    const sequence = await createSequence(false);

    await expect(
      advancePipelineStage(sequence.id, "ANGEFRAGT"),
    ).rejects.toThrow();
  });
});
