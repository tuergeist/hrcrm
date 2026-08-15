import { afterEach, describe, expect, it } from "vitest";
import { scheduleAppointmentAndAdvanceToAngebot } from "../../src/server/db/outreach-sequence";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("scheduleAppointmentAndAdvanceToAngebot", () => {
  afterEach(async () => {
    await resetDb("PipelineStageChange", "OutreachSequence", "Company");
  });

  it("sets appointmentScheduledAt and advances the stage to ANGEBOT", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });
    const sequence = await prisma.outreachSequence.create({
      data: {
        companyId: company.id,
        sequenceNumber: 1,
        currentStage: "IM_GESPRAECH",
        startedAt: new Date(),
      },
    });
    const appointmentScheduledAt = new Date("2026-09-01");

    const updated = await scheduleAppointmentAndAdvanceToAngebot(
      sequence.id,
      appointmentScheduledAt,
    );

    expect(updated.currentStage).toBe("ANGEBOT");
    expect(updated.appointmentScheduledAt?.getTime()).toBe(
      appointmentScheduledAt.getTime(),
    );

    const changes = await prisma.pipelineStageChange.findMany({
      where: { sequenceId: sequence.id },
    });
    expect(changes.map((c) => c.stage)).toEqual(["ANGEBOT"]);
  });
});
