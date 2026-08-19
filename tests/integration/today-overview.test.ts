import { afterEach, describe, expect, it } from "vitest";
import { getTodayOverview } from "../../src/server/db/today";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("getTodayOverview", () => {
  afterEach(async () => {
    await resetDb(
      "FollowUp",
      "ConnectionRequest",
      "VideoEvent",
      "Vacancy",
      "Contact",
      "OutreachSequence",
      "Company",
    );
  });

  it("includes a due follow-up in dueFollowUps (smoke test - full coverage in follow-up.test.ts)", async () => {
    const company = await prisma.company.create({
      data: { name: "Follow-up GmbH", location: "Berlin", source: "BA" },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "VIDEO_RAUS",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });
    await prisma.videoEvent.create({
      data: {
        sequenceId: sequence.id,
        hook: "Hook",
        loomUrl: "https://loom.com/1",
        sentAt: new Date("2026-01-01"),
        channel: "LINKEDIN",
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.dueFollowUps).toHaveLength(1);
    expect(overview.dueFollowUps[0].companyId).toBe(company.id);
  });

  it("lists a qualified RECHERCHIERT company with an active contact and no ConnectionRequest in pendingConnectionRequests, oldest-startedAt first", async () => {
    const older = await prisma.company.create({
      data: {
        name: "Älter GmbH",
        location: "Hamburg",
        source: "BA",
        qualified: true,
      },
    });
    await prisma.contact.create({
      data: {
        companyId: older.id,
        name: "Alte Kontaktperson",
        position: "HR",
        linkedinUrl: "https://linkedin.com/in/alt",
        isActive: true,
      },
    });
    const olderSequence = await prisma.outreachSequence.create({
      data: {
        companyId: older.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });

    const newer = await prisma.company.create({
      data: {
        name: "Neuer GmbH",
        location: "München",
        source: "BA",
        qualified: true,
      },
    });
    await prisma.contact.create({
      data: {
        companyId: newer.id,
        name: "Neue Kontaktperson",
        position: "HR",
        linkedinUrl: "https://linkedin.com/in/neu",
        isActive: true,
      },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: newer.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date("2026-01-05"),
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.pendingConnectionRequests).toHaveLength(2);
    expect(overview.pendingConnectionRequests[0].companyId).toBe(older.id);
    expect(overview.pendingConnectionRequests[0].sequenceId).toBe(
      olderSequence.id,
    );
    expect(overview.pendingConnectionRequests[0].activeContactName).toBe(
      "Alte Kontaktperson",
    );
    expect(overview.pendingConnectionRequests[1].companyId).toBe(newer.id);
  });

  it("excludes a RECHERCHIERT company that already has a ConnectionRequest from pendingConnectionRequests", async () => {
    const company = await prisma.company.create({
      data: {
        name: "Schon Angefragt GmbH",
        location: "Köln",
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
        startedAt: new Date("2026-01-01"),
      },
    });
    await prisma.connectionRequest.create({
      data: {
        sequenceId: sequence.id,
        requestedAt: new Date("2026-01-02"),
        channel: "LINKEDIN",
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.pendingConnectionRequests).toHaveLength(0);
  });

  it("lists a VERNETZT sequence with no VideoEvent in pendingVideos, sorted oldest connectionRequest.acceptedAt first", async () => {
    const olderCompany = await prisma.company.create({
      data: { name: "Video Älter GmbH", location: "Bremen", source: "BA" },
    });
    const olderSequence = await prisma.outreachSequence.create({
      data: {
        companyId: olderCompany.id,
        sequenceNumber: 1,
        currentStage: "VERNETZT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });
    await prisma.connectionRequest.create({
      data: {
        sequenceId: olderSequence.id,
        requestedAt: new Date("2026-01-01"),
        acceptedAt: new Date("2026-01-02"),
        channel: "LINKEDIN",
      },
    });

    const newerCompany = await prisma.company.create({
      data: { name: "Video Neuer GmbH", location: "Leipzig", source: "BA" },
    });
    const newerSequence = await prisma.outreachSequence.create({
      data: {
        companyId: newerCompany.id,
        sequenceNumber: 1,
        currentStage: "VERNETZT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });
    await prisma.connectionRequest.create({
      data: {
        sequenceId: newerSequence.id,
        requestedAt: new Date("2026-01-01"),
        acceptedAt: new Date("2026-01-04"),
        channel: "LINKEDIN",
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.pendingVideos).toHaveLength(2);
    expect(overview.pendingVideos[0].companyId).toBe(olderCompany.id);
    expect(overview.pendingVideos[1].companyId).toBe(newerCompany.id);
  });

  it("excludes a VERNETZT sequence from pendingVideos once its company is marked qualified=false (e.g. disqualified after already reaching VERNETZT)", async () => {
    const company = await prisma.company.create({
      data: {
        name: "Nachträglich Ausgeschlossen GmbH",
        location: "Hamburg",
        source: "BA",
        qualified: false,
        exclusionReason: "KONZERN",
      },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "VERNETZT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });
    await prisma.connectionRequest.create({
      data: {
        sequenceId: sequence.id,
        requestedAt: new Date("2026-01-01"),
        acceptedAt: new Date("2026-01-02"),
        channel: "LINKEDIN",
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.pendingVideos).toHaveLength(0);
  });

  it("lists an unqualified RECHERCHIERT company in unqualifiedCompanies, sorted by earliest vacancy.onlineSince ascending", async () => {
    const laterVacancyCompany = await prisma.company.create({
      data: { name: "Später Online GmbH", location: "Essen", source: "BA" },
    });
    await prisma.vacancy.create({
      data: {
        companyId: laterVacancyCompany.id,
        title: "Vakanz A",
        onlineSince: new Date("2026-01-05"),
        listingUrl: "https://example.com/a",
      },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: laterVacancyCompany.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });

    const earlierVacancyCompany = await prisma.company.create({
      data: { name: "Früher Online GmbH", location: "Dortmund", source: "BA" },
    });
    await prisma.vacancy.create({
      data: {
        companyId: earlierVacancyCompany.id,
        title: "Vakanz B",
        onlineSince: new Date("2026-01-01"),
        listingUrl: "https://example.com/b",
      },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: earlierVacancyCompany.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.unqualifiedCompanies).toHaveLength(2);
    expect(overview.unqualifiedCompanies[0].companyId).toBe(
      earlierVacancyCompany.id,
    );
    expect(overview.unqualifiedCompanies[1].companyId).toBe(
      laterVacancyCompany.id,
    );
  });

  it("null-safely reports no vacancy for an unqualified company with none", async () => {
    const company = await prisma.company.create({
      data: { name: "Keine Vakanz GmbH", location: "Kiel", source: "BA" },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.unqualifiedCompanies).toHaveLength(1);
    expect(overview.unqualifiedCompanies[0].earliestVacancyOnlineSince).toBeNull();
  });

  it("excludes a RECHERCHIERT company with qualified=false from unqualifiedCompanies", async () => {
    const company = await prisma.company.create({
      data: {
        name: "Ausgeschlossen GmbH",
        location: "Nürnberg",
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
        startedAt: new Date("2026-01-01"),
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.unqualifiedCompanies).toHaveLength(0);
  });

  it("FR-011: a company can appear in dueFollowUps while an unrelated company appears in unqualifiedCompanies simultaneously", async () => {
    const followUpCompany = await prisma.company.create({
      data: { name: "Follow-up Firma", location: "Berlin", source: "BA" },
    });
    const followUpSequence = await prisma.outreachSequence.create({
      data: {
        companyId: followUpCompany.id,
        sequenceNumber: 1,
        currentStage: "VIDEO_RAUS",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });
    await prisma.videoEvent.create({
      data: {
        sequenceId: followUpSequence.id,
        hook: "Hook",
        loomUrl: "https://loom.com/2",
        sentAt: new Date("2026-01-01"),
        channel: "LINKEDIN",
      },
    });

    const unqualifiedCompany = await prisma.company.create({
      data: { name: "Unqualifizierte Firma", location: "Bonn", source: "BA" },
    });
    await prisma.outreachSequence.create({
      data: {
        companyId: unqualifiedCompany.id,
        sequenceNumber: 1,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt: new Date("2026-01-01"),
      },
    });

    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.dueFollowUps).toHaveLength(1);
    expect(overview.dueFollowUps[0].companyId).toBe(followUpCompany.id);
    expect(overview.unqualifiedCompanies).toHaveLength(1);
    expect(overview.unqualifiedCompanies[0].companyId).toBe(
      unqualifiedCompany.id,
    );
  });

  it("FR-003: returns all four empty arrays (not null/undefined) when nothing is due", async () => {
    const overview = await getTodayOverview(new Date("2026-01-06"));

    expect(overview.dueFollowUps).toEqual([]);
    expect(overview.pendingConnectionRequests).toEqual([]);
    expect(overview.pendingVideos).toEqual([]);
    expect(overview.unqualifiedCompanies).toEqual([]);
  });
});
