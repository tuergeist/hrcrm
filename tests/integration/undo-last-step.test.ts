import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import { startOutreachSequence, undoLastStep } from "../../src/server/db/outreach-sequence";
import {
  recordConnectionRequestAccepted,
  recordConnectionRequestSent,
} from "../../src/server/db/connection-request";
import { recordVideoSent, recordVideoViewed } from "../../src/server/db/video-event";
import { recordFollowUp } from "../../src/server/db/follow-up";
import { recordResponse } from "../../src/server/db/outreach-sequence";
import { resetDb } from "./helpers/reset-db";

async function newSequence() {
  const company = await prisma.company.create({
    data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
  });
  return startOutreachSequence(company.id);
}

function stagesOf(sequenceId: string) {
  return prisma.pipelineStageChange
    .findMany({ where: { sequenceId }, orderBy: { changedAt: "asc" } })
    .then((rows) => rows.map((r) => r.stage));
}

describe("undoLastStep", () => {
  afterEach(async () => {
    await resetDb(
      "FollowUp",
      "VideoEvent",
      "ConnectionRequest",
      "PipelineStageChange",
      "OutreachSequence",
      "Company",
    );
  });

  it("has nothing to undo on a fresh sequence", async () => {
    const sequence = await newSequence();

    await expect(undoLastStep(sequence.id)).resolves.toBeNull();
  });

  it("takes back a sent connection request, stage and row", async () => {
    const sequence = await newSequence();
    await recordConnectionRequestSent(sequence.id, new Date(), "LINKEDIN");

    const undone = await undoLastStep(sequence.id);

    expect(undone).toBe("CONNECTION_REQUEST_SENT");
    expect(
      await prisma.connectionRequest.findUnique({
        where: { sequenceId: sequence.id },
      }),
    ).toBeNull();
    expect(await stagesOf(sequence.id)).toEqual(["RECHERCHIERT"]);
    const after = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(after.currentStage).toBe("RECHERCHIERT");
  });

  it("takes back only the acceptance, leaving the request intact", async () => {
    const sequence = await newSequence();
    await recordConnectionRequestSent(sequence.id, new Date(), "LINKEDIN");
    await recordConnectionRequestAccepted(sequence.id, new Date());

    const undone = await undoLastStep(sequence.id);

    expect(undone).toBe("CONNECTION_REQUEST_ACCEPTED");
    const request = await prisma.connectionRequest.findUniqueOrThrow({
      where: { sequenceId: sequence.id },
    });
    expect(request.acceptedAt).toBeNull();
    expect(await stagesOf(sequence.id)).toEqual(["RECHERCHIERT", "ANGEFRAGT"]);
  });

  it("takes back a sent video", async () => {
    const sequence = await newSequence();
    await recordConnectionRequestSent(sequence.id, new Date(), "LINKEDIN");
    await recordConnectionRequestAccepted(sequence.id, new Date());
    await recordVideoSent(sequence.id, "Hook", "https://loom.com/x", new Date(), "LINKEDIN");

    const undone = await undoLastStep(sequence.id);

    expect(undone).toBe("VIDEO_SENT");
    expect(
      await prisma.videoEvent.findUnique({ where: { sequenceId: sequence.id } }),
    ).toBeNull();
    const after = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(after.currentStage).toBe("VERNETZT");
  });

  it("takes back a recorded view without touching the stage", async () => {
    const sequence = await newSequence();
    await recordConnectionRequestSent(sequence.id, new Date(), "LINKEDIN");
    await recordConnectionRequestAccepted(sequence.id, new Date());
    await recordVideoSent(sequence.id, "Hook", "https://loom.com/x", new Date(), "LINKEDIN");
    await recordVideoViewed(sequence.id, 42);

    const undone = await undoLastStep(sequence.id);

    expect(undone).toBe("VIDEO_VIEWED");
    const video = await prisma.videoEvent.findUniqueOrThrow({
      where: { sequenceId: sequence.id },
    });
    expect(video.viewed).toBe(false);
    expect(video.viewDurationSeconds).toBeNull();
    const after = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(after.currentStage).toBe("VIDEO_RAUS");
  });

  it("takes back the latest follow-up first, one at a time", async () => {
    const sequence = await newSequence();
    await recordConnectionRequestSent(sequence.id, new Date(), "LINKEDIN");
    await recordConnectionRequestAccepted(sequence.id, new Date());
    await recordVideoSent(sequence.id, "Hook", "https://loom.com/x", new Date(), "LINKEDIN");
    await recordFollowUp(sequence.id, "FU1", new Date(2026, 0, 4), "LINKEDIN");
    await recordFollowUp(sequence.id, "FU2", new Date(2026, 0, 10), "LINKEDIN");

    expect(await undoLastStep(sequence.id)).toBe("FOLLOW_UP");

    const left = await prisma.followUp.findMany({
      where: { sequenceId: sequence.id },
    });
    expect(left.map((f) => f.followUpNumber)).toEqual(["FU1"]);
  });

  it("takes back a recorded response and steps the stage back", async () => {
    const sequence = await newSequence();
    await recordConnectionRequestSent(sequence.id, new Date(), "LINKEDIN");
    await recordConnectionRequestAccepted(sequence.id, new Date());
    await recordVideoSent(sequence.id, "Hook", "https://loom.com/x", new Date(), "LINKEDIN");
    await recordResponse(sequence.id, new Date(), "LINKEDIN");

    const undone = await undoLastStep(sequence.id);

    expect(undone).toBe("RESPONSE");
    const after = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(after.respondedAt).toBeNull();
    expect(after.respondedVia).toBeNull();
    expect(after.currentStage).toBe("VIDEO_RAUS");
  });

  it("unwinds the whole sequence step by step", async () => {
    const sequence = await newSequence();
    await recordConnectionRequestSent(sequence.id, new Date(), "LINKEDIN");
    await recordConnectionRequestAccepted(sequence.id, new Date());
    await recordVideoSent(sequence.id, "Hook", "https://loom.com/x", new Date(), "LINKEDIN");

    expect(await undoLastStep(sequence.id)).toBe("VIDEO_SENT");
    expect(await undoLastStep(sequence.id)).toBe("CONNECTION_REQUEST_ACCEPTED");
    expect(await undoLastStep(sequence.id)).toBe("CONNECTION_REQUEST_SENT");
    expect(await undoLastStep(sequence.id)).toBeNull();

    const after = await prisma.outreachSequence.findUniqueOrThrow({
      where: { id: sequence.id },
    });
    expect(after.currentStage).toBe("RECHERCHIERT");
    expect(await stagesOf(sequence.id)).toEqual(["RECHERCHIERT"]);
  });
});
