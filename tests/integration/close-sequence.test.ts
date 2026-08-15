import { afterEach, describe, expect, it } from "vitest";
import { closeSequence } from "../../src/server/db/outreach-sequence";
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

describe("closeSequence", () => {
  afterEach(async () => {
    await resetDb("Closure", "OutreachSequence", "Company");
  });

  it("sets followUpDate and deletionDate for KEINE_REAKTION, closes the sequence", async () => {
    const sequence = await createSequence();
    const closedAt = new Date("2026-01-01T00:00:00.000Z");

    const closure = await closeSequence(sequence.id, "KEINE_REAKTION", closedAt);

    expect(closure.followUpDate).not.toBeNull();
    expect(closure.deletionDate).not.toBeNull();

    const updated = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(updated.isActive).toBe(false);
  });

  it("sets followUpDate and deletionDate for ABSAGE", async () => {
    const sequence = await createSequence();

    const closure = await closeSequence(sequence.id, "ABSAGE", new Date());

    expect(closure.followUpDate).not.toBeNull();
    expect(closure.deletionDate).not.toBeNull();
  });

  it("leaves followUpDate/deletionDate null for TERMIN", async () => {
    const sequence = await createSequence();

    const closure = await closeSequence(sequence.id, "TERMIN");

    expect(closure.followUpDate).toBeNull();
    expect(closure.deletionDate).toBeNull();
  });

  it("rejects a sequence that already has a Closure", async () => {
    const sequence = await createSequence();
    await closeSequence(sequence.id, "TERMIN");

    await expect(closeSequence(sequence.id, "ABSAGE")).rejects.toThrow();
  });
});
