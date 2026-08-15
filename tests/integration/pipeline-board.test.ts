import { afterEach, describe, expect, it } from "vitest";
import type { PipelineStage } from "../../src/generated/prisma/enums";
import { getActivePipelineBoard } from "../../src/server/db/outreach-sequence";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

const ALL_STAGES: PipelineStage[] = [
  "RECHERCHIERT",
  "ANGEFRAGT",
  "VERNETZT",
  "VIDEO_RAUS",
  "IM_GESPRAECH",
  "ANGEBOT",
];

describe("getActivePipelineBoard", () => {
  afterEach(async () => {
    await resetDb("Vacancy", "Contact", "OutreachSequence", "Company");
  });

  it("returns all six PipelineStage buckets, even when empty", async () => {
    const board = await getActivePipelineBoard();

    for (const stage of ALL_STAGES) {
      expect(board[stage]).toEqual([]);
    }
  });

  it("only includes isActive=true sequences", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "ANGEBOT",
        isActive: false,
        startedAt: new Date(),
      },
    });

    const board = await getActivePipelineBoard();

    expect(board.ANGEBOT).toHaveLength(0);
  });

  it("carries a 'kein Ansprechpartner'/'keine Vakanz' hint when a company has neither", async () => {
    const company = await prisma.company.create({
      data: { name: "Beta AG", location: "München", source: "BA" },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date(),
      },
    });

    const board = await getActivePipelineBoard();
    const entry = board.RECHERCHIERT.find(
      (e) => e.sequenceId === sequence.id,
    );

    expect(entry).toBeDefined();
    expect(entry?.activeContactName).toBeNull();
    expect(entry?.vacancyTitle).toBeNull();
  });

  it("groups an active sequence with contact and vacancy into the right stage bucket", async () => {
    const company = await prisma.company.create({
      data: { name: "Gamma OHG", location: "Köln", source: "BA" },
    });
    await prisma.vacancy.create({
      data: {
        companyId: company.id,
        title: "Bauleiter (m/w/d)",
        onlineSince: new Date(),
        listingUrl: "https://example.com/gamma-bauleiter",
      },
    });
    await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Erika Musterfrau",
        position: "HR",
        linkedinUrl: "https://linkedin.com/in/erika",
        isActive: true,
      },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "VERNETZT",
        isActive: true,
        startedAt: new Date(),
      },
    });

    const board = await getActivePipelineBoard();
    const entry = board.VERNETZT.find((e) => e.sequenceId === sequence.id);

    expect(entry).toBeDefined();
    expect(entry?.companyName).toBe("Gamma OHG");
    expect(entry?.activeContactName).toBe("Erika Musterfrau");
    expect(entry?.vacancyTitle).toBe("Bauleiter (m/w/d)");
  });
});
