import { afterEach, describe, expect, it } from "vitest";
import { closeSequence, recordResponse } from "../../src/server/db/outreach-sequence";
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

describe("recordResponse reopening a closed sequence", () => {
  afterEach(async () => {
    await resetDb("PipelineStageChange", "Closure", "OutreachSequence", "Company");
  });

  it("deletes the Closure and reactivates the sequence on a later response", async () => {
    const sequence = await createSequence();
    await closeSequence(sequence.id, "KEINE_REAKTION");

    await recordResponse(sequence.id, new Date(), "EMAIL");

    const closure = await prisma.closure.findUnique({
      where: { sequenceId: sequence.id },
    });
    expect(closure).toBeNull();

    const updated = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(updated.isActive).toBe(true);
    expect(updated.currentStage).toBe("IM_GESPRAECH");
  });
});
