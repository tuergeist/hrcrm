import { afterEach, describe, expect, it } from "vitest";
import {
  recordConnectionRequestAccepted,
  recordConnectionRequestSent,
} from "../../src/server/db/connection-request";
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
      currentStage: "RECHERCHIERT",
      startedAt: new Date(),
    },
  });
}

describe("recordConnectionRequestSent", () => {
  afterEach(async () => {
    await resetDb(
      "PipelineStageChange",
      "ConnectionRequest",
      "OutreachSequence",
      "Company",
    );
  });

  it("creates a ConnectionRequest and advances the stage to ANGEFRAGT", async () => {
    const sequence = await createSequence();
    const requestedAt = new Date("2026-08-10");

    const updated = await recordConnectionRequestSent(
      sequence.id,
      requestedAt,
      "LINKEDIN",
    );

    expect(updated.currentStage).toBe("ANGEFRAGT");

    const cr = await prisma.connectionRequest.findUniqueOrThrow({
      where: { sequenceId: sequence.id },
    });
    expect(cr.requestedAt.getTime()).toBe(requestedAt.getTime());
    expect(cr.channel).toBe("LINKEDIN");
    expect(cr.acceptedAt).toBeNull();

    const changes = await prisma.pipelineStageChange.findMany({
      where: { sequenceId: sequence.id },
    });
    expect(changes).toHaveLength(1);
    expect(changes[0].stage).toBe("ANGEFRAGT");
  });
});

describe("recordConnectionRequestAccepted", () => {
  afterEach(async () => {
    await resetDb(
      "PipelineStageChange",
      "ConnectionRequest",
      "OutreachSequence",
      "Company",
    );
  });

  it("sets acceptedAt and advances the stage to VERNETZT", async () => {
    const sequence = await createSequence();
    const requestedAt = new Date("2026-08-10");
    await recordConnectionRequestSent(sequence.id, requestedAt, "LINKEDIN");

    const acceptedAt = new Date("2026-08-12");
    const updated = await recordConnectionRequestAccepted(
      sequence.id,
      acceptedAt,
    );

    expect(updated.currentStage).toBe("VERNETZT");

    const cr = await prisma.connectionRequest.findUniqueOrThrow({
      where: { sequenceId: sequence.id },
    });
    expect(cr.acceptedAt?.getTime()).toBe(acceptedAt.getTime());

    const changes = await prisma.pipelineStageChange.findMany({
      where: { sequenceId: sequence.id },
      orderBy: { changedAt: "asc" },
    });
    expect(changes.map((c) => c.stage)).toEqual(["ANGEFRAGT", "VERNETZT"]);
  });
});
