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
    await resetDb(
      "ConnectionRequest",
      "VideoEvent",
      "Vacancy",
      "Contact",
      "OutreachSequence",
      "Company",
    );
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

  it("excludes companies marked qualified=false, even with an active sequence - nothing to do with an excluded company on the board", async () => {
    const company = await prisma.company.create({
      data: {
        name: "Konzern AG",
        location: "Frankfurt",
        source: "BA",
        qualified: false,
        exclusionReason: "KONZERN",
      },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date(),
      },
    });

    const board = await getActivePipelineBoard();

    expect(board.RECHERCHIERT).toHaveLength(0);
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

  it("carries qualified/connectionRequestSent/connectionRequestAccepted/videoViewed/responded fields (research.md §4)", async () => {
    const company = await prisma.company.create({
      data: {
        name: "Delta KG",
        location: "Stuttgart",
        source: "BA",
        qualified: true,
      },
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
    const entry = board.RECHERCHIERT.find((e) => e.sequenceId === sequence.id);

    expect(entry).toBeDefined();
    expect(entry?.qualified).toBe(true);
    expect(entry?.connectionRequestSent).toBe(false);
    expect(entry?.connectionRequestAccepted).toBe(false);
    expect(entry?.videoViewed).toBe(false);
    expect(entry?.responded).toBe(false);
  });

  it("defaults qualified to null when the company has no qualification decision yet", async () => {
    const company = await prisma.company.create({
      data: { name: "Epsilon UG", location: "Mainz", source: "BA" },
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
    const entry = board.RECHERCHIERT.find((e) => e.sequenceId === sequence.id);

    expect(entry?.qualified).toBeNull();
  });

  it("sets connectionRequestSent=true when a ConnectionRequest row exists", async () => {
    const company = await prisma.company.create({
      data: { name: "Zeta OHG", location: "Wiesbaden", source: "BA" },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "ANGEFRAGT",
        isActive: true,
        startedAt: new Date(),
      },
    });
    await prisma.connectionRequest.create({
      data: {
        sequenceId: sequence.id,
        requestedAt: new Date(),
        channel: "LINKEDIN",
      },
    });

    const board = await getActivePipelineBoard();
    const entry = board.ANGEFRAGT.find((e) => e.sequenceId === sequence.id);

    expect(entry?.connectionRequestSent).toBe(true);
    expect(entry?.connectionRequestAccepted).toBe(false);
  });

  it("sets connectionRequestAccepted=true when the ConnectionRequest has acceptedAt set", async () => {
    const company = await prisma.company.create({
      data: { name: "Eta GmbH", location: "Erfurt", source: "BA" },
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
    await prisma.connectionRequest.create({
      data: {
        sequenceId: sequence.id,
        requestedAt: new Date(),
        acceptedAt: new Date(),
        channel: "LINKEDIN",
      },
    });

    const board = await getActivePipelineBoard();
    const entry = board.VERNETZT.find((e) => e.sequenceId === sequence.id);

    expect(entry?.connectionRequestAccepted).toBe(true);
  });

  it("sets videoViewed=true when the VideoEvent has viewed=true", async () => {
    const company = await prisma.company.create({
      data: { name: "Theta AG", location: "Kassel", source: "BA" },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "VIDEO_RAUS",
        isActive: true,
        startedAt: new Date(),
      },
    });
    await prisma.videoEvent.create({
      data: {
        sequenceId: sequence.id,
        hook: "Hook",
        loomUrl: "https://loom.com/theta",
        sentAt: new Date(),
        channel: "LINKEDIN",
        viewed: true,
      },
    });

    const board = await getActivePipelineBoard();
    const entry = board.VIDEO_RAUS.find((e) => e.sequenceId === sequence.id);

    expect(entry?.videoViewed).toBe(true);
  });

  it("sets videoViewed=false when the VideoEvent has viewed=false", async () => {
    const company = await prisma.company.create({
      data: { name: "Iota SE", location: "Rostock", source: "BA" },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "VIDEO_RAUS",
        isActive: true,
        startedAt: new Date(),
      },
    });
    await prisma.videoEvent.create({
      data: {
        sequenceId: sequence.id,
        hook: "Hook",
        loomUrl: "https://loom.com/iota",
        sentAt: new Date(),
        channel: "LINKEDIN",
        viewed: false,
      },
    });

    const board = await getActivePipelineBoard();
    const entry = board.VIDEO_RAUS.find((e) => e.sequenceId === sequence.id);

    expect(entry?.videoViewed).toBe(false);
  });

  it("sets responded=true when the sequence has respondedAt set", async () => {
    const company = await prisma.company.create({
      data: { name: "Kappa PartG", location: "Kiel", source: "BA" },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "IM_GESPRAECH",
        isActive: true,
        startedAt: new Date(),
        respondedAt: new Date(),
        respondedVia: "LINKEDIN",
      },
    });

    const board = await getActivePipelineBoard();
    const entry = board.IM_GESPRAECH.find((e) => e.sequenceId === sequence.id);

    expect(entry?.responded).toBe(true);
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
