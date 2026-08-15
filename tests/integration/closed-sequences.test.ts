import { afterEach, describe, expect, it } from "vitest";
import { listClosedSequences } from "../../src/server/db/outreach-sequence";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("listClosedSequences", () => {
  afterEach(async () => {
    await resetDb("Closure", "OutreachSequence", "Company");
  });

  it("lists sequences with isActive=false, including company and closure", async () => {
    const activeCompany = await prisma.company.create({
      data: { name: "Aktiv GmbH", location: "Berlin", source: "BA" },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: activeCompany.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        startedAt: new Date(),
        isActive: true,
      },
    });

    const closedCompany = await prisma.company.create({
      data: { name: "Geschlossen GmbH", location: "München", source: "BA" },
    });
    const closedSequence = await prisma.outreachSequence.create({
      data: {
        companyId: closedCompany.id,
        sequenceNumber: 1,
        currentStage: "VIDEO_RAUS",
        startedAt: new Date(),
        isActive: false,
      },
    });
    await prisma.closure.create({
      data: {
        sequenceId: closedSequence.id,
        result: "KEINE_REAKTION",
        closedAt: new Date(),
      },
    });

    const closed = await listClosedSequences();

    expect(closed).toHaveLength(1);
    expect(closed[0].id).toBe(closedSequence.id);
    expect(closed[0].company.name).toBe("Geschlossen GmbH");
    expect(closed[0].closure?.result).toBe("KEINE_REAKTION");
  });
});
