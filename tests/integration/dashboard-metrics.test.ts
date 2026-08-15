import { afterEach, describe, expect, it } from "vitest";
import { getDashboardMetrics } from "../../src/server/db/dashboard";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

async function createSequence(companyName: string) {
  const company = await prisma.company.create({
    data: { name: companyName, location: "Berlin", source: "BA" },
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

describe("getDashboardMetrics", () => {
  afterEach(async () => {
    await resetDb(
      "VideoEvent",
      "ConnectionRequest",
      "OutreachSequence",
      "Company",
    );
  });

  it("computes counts and ratios for the given date range", async () => {
    const from = new Date("2026-08-01");
    const to = new Date("2026-08-31");

    // Sequence 1: full funnel - connection request, accepted, video sent+viewed, responded, appointment
    const seq1 = await createSequence("Alpha GmbH");
    await prisma.connectionRequest.create({
      data: {
        sequenceId: seq1.id,
        requestedAt: new Date("2026-08-05"),
        acceptedAt: new Date("2026-08-07"),
      },
    });
    await prisma.videoEvent.create({
      data: {
        sequenceId: seq1.id,
        hook: "Hook",
        loomUrl: "https://loom.com/share/1",
        sentAt: new Date("2026-08-08"),
        channel: "LINKEDIN",
        viewed: true,
      },
    });
    await prisma.outreachSequence.update({
      where: { id: seq1.id },
      data: {
        respondedAt: new Date("2026-08-10"),
        appointmentScheduledAt: new Date("2026-08-15"),
      },
    });

    // Sequence 2: contacted, accepted, video sent but not viewed, no response
    const seq2 = await createSequence("Beta AG");
    await prisma.connectionRequest.create({
      data: {
        sequenceId: seq2.id,
        requestedAt: new Date("2026-08-06"),
        acceptedAt: new Date("2026-08-08"),
      },
    });
    await prisma.videoEvent.create({
      data: {
        sequenceId: seq2.id,
        hook: "Hook",
        loomUrl: "https://loom.com/share/2",
        sentAt: new Date("2026-08-09"),
        channel: "LINKEDIN",
        viewed: false,
      },
    });

    // Sequence 3: contacted, not accepted, outside range entirely for accept
    const seq3 = await createSequence("Gamma OHG");
    await prisma.connectionRequest.create({
      data: { sequenceId: seq3.id, requestedAt: new Date("2026-08-20") },
    });

    // Sequence 4: outside the date range entirely
    const seq4 = await createSequence("Delta KG");
    await prisma.connectionRequest.create({
      data: { sequenceId: seq4.id, requestedAt: new Date("2026-07-01") },
    });

    const metrics = await getDashboardMetrics(from, to);

    expect(metrics.kontakte).toBe(3);
    expect(metrics.annahmen).toBe(2);
    expect(metrics.views).toBe(1);
    expect(metrics.antworten).toBe(1);
    expect(metrics.termine).toBe(1);

    expect(metrics.annahmequote).toBeCloseTo(2 / 3);
    expect(metrics.viewRate).toBeCloseTo(1 / 2);
    expect(metrics.antwortquoteVideo).toBeCloseTo(1 / 1);
    expect(metrics.terminquote).toBeCloseTo(1 / 1);

    expect(metrics.lowSampleSize).toBe(true);
  });

  it("returns zero ratios (not NaN/Infinity) when the denominator is zero", async () => {
    const from = new Date("2026-08-01");
    const to = new Date("2026-08-31");

    const metrics = await getDashboardMetrics(from, to);

    expect(metrics.kontakte).toBe(0);
    expect(metrics.annahmequote).toBe(0);
    expect(metrics.viewRate).toBe(0);
    expect(metrics.antwortquoteVideo).toBe(0);
    expect(metrics.terminquote).toBe(0);
    expect(metrics.lowSampleSize).toBe(true);
  });
});
