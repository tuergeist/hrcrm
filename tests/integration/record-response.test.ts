import { afterEach, describe, expect, it } from "vitest";
import { recordResponse } from "../../src/server/db/outreach-sequence";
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

describe("recordResponse", () => {
  afterEach(async () => {
    await resetDb("PipelineStageChange", "OutreachSequence", "Company");
  });

  it("sets respondedAt/respondedVia and advances currentStage to IM_GESPRAECH", async () => {
    const sequence = await createSequence();
    const respondedAt = new Date("2026-08-20T10:00:00.000Z");

    const updated = await recordResponse(sequence.id, respondedAt, "LINKEDIN");

    expect(updated.respondedAt?.toISOString()).toBe(respondedAt.toISOString());
    expect(updated.respondedVia).toBe("LINKEDIN");
    expect(updated.currentStage).toBe("IM_GESPRAECH");
  });
});
