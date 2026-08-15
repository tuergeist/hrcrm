import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import { startOutreachSequence } from "../../src/server/db/outreach-sequence";
import { resetDb } from "./helpers/reset-db";

describe("OutreachSequence", () => {
  afterEach(async () => {
    await resetDb("PipelineStageChange", "OutreachSequence", "Company");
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

  describe("startOutreachSequence", () => {
    it("creates an active sequence at RECHERCHIERT plus the matching initial PipelineStageChange", async () => {
      const company = await prisma.company.create({
        data: { name: "Gamma OHG", location: "Köln", source: "BA" },
      });

      const before = new Date();
      const sequence = await startOutreachSequence(company.id);
      const after = new Date();

      expect(sequence.companyId).toBe(company.id);
      expect(sequence.sequenceNumber).toBe(1);
      expect(sequence.currentStage).toBe("RECHERCHIERT");
      expect(sequence.isActive).toBe(true);
      expect(sequence.startedAt.getTime()).toBeGreaterThanOrEqual(
        before.getTime(),
      );
      expect(sequence.startedAt.getTime()).toBeLessThanOrEqual(
        after.getTime(),
      );

      const changes = await prisma.pipelineStageChange.findMany({
        where: { sequenceId: sequence.id },
      });
      expect(changes).toHaveLength(1);
      expect(changes[0].stage).toBe("RECHERCHIERT");
    });

    it("rejects when the company already has an active sequence", async () => {
      const company = await prisma.company.create({
        data: { name: "Delta KG", location: "Leipzig", source: "BA" },
      });
      await startOutreachSequence(company.id);

      await expect(startOutreachSequence(company.id)).rejects.toThrow();
    });

    it("reopening a company whose only sequence is closed creates sequenceNumber 2", async () => {
      const company = await prisma.company.create({
        data: { name: "Epsilon SE", location: "Hamburg", source: "BA" },
      });
      const first = await prisma.outreachSequence.create({
        data: {
          companyId: company.id,
          sequenceNumber: 1,
          currentStage: "RECHERCHIERT",
          startedAt: new Date(),
          isActive: false,
        },
      });
      await prisma.closure.create({
        data: {
          sequenceId: first.id,
          result: "KEINE_REAKTION",
          closedAt: new Date(),
        },
      });

      const reopened = await startOutreachSequence(company.id);

      expect(reopened.sequenceNumber).toBe(2);
      expect(reopened.currentStage).toBe("RECHERCHIERT");
      expect(reopened.isActive).toBe(true);
    });
  });
});
