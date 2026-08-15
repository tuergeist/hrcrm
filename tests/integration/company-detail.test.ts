import { afterEach, describe, expect, it } from "vitest";
import { getCompanyDetail } from "../../src/server/db/company";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("getCompanyDetail", () => {
  afterEach(async () => {
    await resetDb(
      "Closure",
      "FollowUp",
      "VideoEvent",
      "ConnectionRequest",
      "PipelineStageChange",
      "OutreachSequence",
      "Vacancy",
      "Contact",
      "Company",
    );
  });

  it("throws for an unknown companyId", async () => {
    await expect(getCompanyDetail("does-not-exist")).rejects.toThrow();
  });

  it("returns company + vacancies + contacts + active sequence with its sub-rows, plus prior closed sequences", async () => {
    const company = await prisma.company.create({
      data: { name: "Delta KG", location: "Leipzig", source: "BA" },
    });
    await prisma.vacancy.create({
      data: {
        companyId: company.id,
        title: "Elektriker (m/w/d)",
        onlineSince: new Date(),
        listingUrl: "https://example.com/delta-elektriker",
      },
    });
    const contact = await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Kontakt D",
        position: "HR",
        linkedinUrl: "https://linkedin.com/in/kontakt-d",
        isActive: true,
      },
    });

    const closedSequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "IM_GESPRAECH",
        isActive: false,
        startedAt: new Date(),
      },
    });
    await prisma.closure.create({
      data: {
        sequenceId: closedSequence.id,
        result: "KEINE_REAKTION",
        closedAt: new Date(),
      },
    });

    const activeSequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 2,
        currentStage: "VIDEO_RAUS",
        isActive: true,
        startedAt: new Date(),
      },
    });
    await prisma.pipelineStageChange.create({
      data: {
        sequenceId: activeSequence.id,
        stage: "RECHERCHIERT",
        changedAt: new Date(),
      },
    });
    await prisma.connectionRequest.create({
      data: { sequenceId: activeSequence.id, requestedAt: new Date() },
    });
    await prisma.videoEvent.create({
      data: {
        sequenceId: activeSequence.id,
        hook: "Hook",
        loomUrl: "https://loom.com/share/xyz",
        sentAt: new Date(),
        channel: "LINKEDIN",
      },
    });
    await prisma.followUp.create({
      data: {
        sequenceId: activeSequence.id,
        followUpNumber: "FU1",
        sentAt: new Date(),
        channel: "LINKEDIN",
      },
    });

    const detail = await getCompanyDetail(company.id);

    expect(detail.name).toBe("Delta KG");
    expect(detail.vacancies).toHaveLength(1);
    expect(detail.contacts).toHaveLength(1);
    expect(detail.contacts[0].id).toBe(contact.id);

    expect(detail.activeSequence).not.toBeNull();
    expect(detail.activeSequence?.id).toBe(activeSequence.id);
    expect(detail.activeSequence?.stageChanges).toHaveLength(1);
    expect(detail.activeSequence?.connectionRequest).not.toBeNull();
    expect(detail.activeSequence?.videoEvent).not.toBeNull();
    expect(detail.activeSequence?.followUps).toHaveLength(1);

    expect(detail.closedSequences).toHaveLength(1);
    expect(detail.closedSequences[0].id).toBe(closedSequence.id);
    expect(detail.closedSequences[0].closure?.result).toBe("KEINE_REAKTION");
  });

  it("activeSequence is null when the company has no active sequence", async () => {
    const company = await prisma.company.create({
      data: { name: "Epsilon SE", location: "Hamburg", source: "BA" },
    });

    const detail = await getCompanyDetail(company.id);

    expect(detail.activeSequence).toBeNull();
  });
});
