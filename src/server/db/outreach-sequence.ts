import {
  PipelineStage as PipelineStageEnum,
  type Channel,
  type ClosureResult,
  type PipelineStage,
} from "../../generated/prisma/enums";
import type { ClosureModel } from "../../generated/prisma/models/Closure";
import type { ContactModel } from "../../generated/prisma/models/Contact";
import type { OutreachSequenceModel } from "../../generated/prisma/models/OutreachSequence";
import { addMonths, computeDeletionDate } from "./deletion-policy";
import { prisma } from "./client";
import {
  determineUndoableStep,
  type UndoableStep,
} from "../../lib/undo-step";

/**
 * One card on the pipeline board (contracts/server-actions.md `/pipeline`).
 * The `qualified`/`connectionRequest*`/`videoViewed`/`responded` fields back
 * the quick-action eligibility check (research.md §4, data-model.md) -
 * additive over the original 003 shape.
 */
export type PipelineBoardEntry = {
  sequenceId: string;
  companyId: string;
  companyName: string;
  location: string;
  activeContactName: string | null;
  vacancyTitle: string | null;
  qualified: boolean | null;
  connectionRequestSent: boolean;
  connectionRequestAccepted: boolean;
  videoViewed: boolean;
  responded: boolean;
};

/**
 * Opens a company's next OutreachSequence at PipelineStage.RECHERCHIERT,
 * inserting the matching initial PipelineStageChange row in one transaction
 * - same "single write path" discipline advancePipelineStage uses for later
 * transitions (specs/001-crm-datenmodell/contracts/service-layer.md, I1).
 * `sequenceNumber` is the highest existing sequenceNumber for this company
 * plus one (`1` for a genuinely new company, `2`+ when reopening a company
 * whose prior sequence(s) are all closed - FR-017, research.md §6). Rejects
 * when the company already has an active sequence (the DB's partial unique
 * index would also catch this, but a domain-specific error message here
 * matches the other functions in this file).
 */
export async function startOutreachSequence(
  companyId: string,
): Promise<OutreachSequenceModel> {
  const existingActive = await prisma.outreachSequence.findFirst({
    where: { companyId, isActive: true },
  });
  if (existingActive) {
    throw new Error(
      `startOutreachSequence: company ${companyId} already has an active sequence`,
    );
  }

  const startedAt = new Date();

  return prisma.$transaction(async (tx) => {
    const { _max } = await tx.outreachSequence.aggregate({
      where: { companyId },
      _max: { sequenceNumber: true },
    });
    const sequenceNumber = (_max.sequenceNumber ?? 0) + 1;

    const sequence = await tx.outreachSequence.create({
      data: {
        companyId,
        sequenceNumber,
        currentStage: "RECHERCHIERT",
        isActive: true,
        startedAt,
      },
    });

    await tx.pipelineStageChange.create({
      data: {
        sequenceId: sequence.id,
        stage: "RECHERCHIERT",
        changedAt: startedAt,
      },
    });

    return sequence;
  });
}

/**
 * Sets exactly one active contact per company (FR-003, research.md §10).
 * Does not touch OutreachSequence/currentStage - a contact change is
 * independent of pipeline status (contracts/service-layer.md).
 */
export async function setActiveContact(
  companyId: string,
  contactId: string,
): Promise<ContactModel> {
  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
  });
  if (!contact || contact.companyId !== companyId) {
    throw new Error(
      `setActiveContact: contact ${contactId} does not belong to company ${companyId}`,
    );
  }

  const [, updated] = await prisma.$transaction([
    prisma.contact.updateMany({
      where: { companyId, id: { not: contactId }, isActive: true },
      data: { isActive: false },
    }),
    prisma.contact.update({
      where: { id: contactId },
      data: { isActive: true },
    }),
  ]);

  return updated;
}

/**
 * Advances a sequence to `stage`, inserting a PipelineStageChange audit row
 * and updating the denormalized `currentStage` in one transaction
 * (research.md §7 - this is the single sanctioned write path for
 * `currentStage`). Rejects a closed (isActive=false) sequence. Does not
 * enforce forward-only order - a correction is allowed, the history log is
 * the audit trail (contracts/service-layer.md).
 */
export async function advancePipelineStage(
  sequenceId: string,
  stage: PipelineStage,
  changedAt: Date = new Date(),
): Promise<OutreachSequenceModel> {
  const sequence = await prisma.outreachSequence.findUnique({
    where: { id: sequenceId },
  });
  if (!sequence || !sequence.isActive) {
    throw new Error(
      `advancePipelineStage: sequence ${sequenceId} is not active`,
    );
  }

  const [, updated] = await prisma.$transaction([
    prisma.pipelineStageChange.create({
      data: { sequenceId, stage, changedAt },
    }),
    prisma.outreachSequence.update({
      where: { id: sequenceId },
      data: { currentStage: stage },
    }),
  ]);

  return updated;
}

/**
 * Records that the contact responded, and advances the sequence to
 * IM_GESPRAECH via advancePipelineStage (contracts/service-layer.md). If the
 * sequence already has a Closure, deletes it and reactivates the sequence
 * first (FR-014's "Antwort... muss... die Löschfrist zurücksetzen können").
 */
export async function recordResponse(
  sequenceId: string,
  respondedAt: Date,
  channel: Channel,
): Promise<OutreachSequenceModel> {
  const existingClosure = await prisma.closure.findUnique({
    where: { sequenceId },
  });

  if (existingClosure) {
    await prisma.$transaction([
      prisma.closure.delete({ where: { sequenceId } }),
      prisma.outreachSequence.update({
        where: { id: sequenceId },
        data: { isActive: true, respondedAt, respondedVia: channel },
      }),
    ]);
  } else {
    await prisma.outreachSequence.update({
      where: { id: sequenceId },
      data: { respondedAt, respondedVia: channel },
    });
  }

  return advancePipelineStage(sequenceId, "IM_GESPRAECH", respondedAt);
}

/**
 * Closes a sequence with `result`, creating its Closure row and setting
 * `isActive = false` in one transaction. For ABSAGE/KEINE_REAKTION,
 * auto-proposes `followUpDate` (closedAt + 3 months) and `deletionDate`
 * (deletion-policy.ts); TERMIN leaves both null (contracts/service-layer.md).
 * Rejects a sequence that already has a Closure - call recordResponse first
 * to reopen before closing again.
 */
export async function closeSequence(
  sequenceId: string,
  result: ClosureResult,
  closedAt: Date = new Date(),
): Promise<ClosureModel> {
  const existing = await prisma.closure.findUnique({ where: { sequenceId } });
  if (existing) {
    throw new Error(
      `closeSequence: sequence ${sequenceId} already has a Closure`,
    );
  }

  const needsFollowUp = result === "ABSAGE" || result === "KEINE_REAKTION";

  const [closure] = await prisma.$transaction([
    prisma.closure.create({
      data: {
        sequenceId,
        result,
        closedAt,
        followUpDate: needsFollowUp ? addMonths(closedAt, 3) : null,
        deletionDate: needsFollowUp ? computeDeletionDate(closedAt) : null,
      },
    }),
    prisma.outreachSequence.update({
      where: { id: sequenceId },
      data: { isActive: false },
    }),
  ]);

  return closure;
}

/**
 * Counts how many of {ConnectionRequest, VideoEvent, FollowUp×2} exist for
 * the sequence (0-4) - read-only helper backing the "4 Kontakte" rule
 * (FR-013/SC-004). Does not enforce the limit itself.
 */
export async function countContactAttempts(
  sequenceId: string,
): Promise<number> {
  const [connectionRequest, videoEvent, followUpCount] = await Promise.all([
    prisma.connectionRequest.findUnique({ where: { sequenceId } }),
    prisma.videoEvent.findUnique({ where: { sequenceId } }),
    prisma.followUp.count({ where: { sequenceId } }),
  ]);

  return (connectionRequest ? 1 : 0) + (videoEvent ? 1 : 0) + followUpCount;
}

/**
 * Sets `appointmentScheduledAt` and advances the sequence to ANGEBOT via
 * advancePipelineStage (research.md §7 - the one sanctioned way to reach
 * PipelineStage.ANGEBOT). Called by closeCompanySequence before closeSequence
 * when the Abschluss result is TERMIN.
 */
export async function scheduleAppointmentAndAdvanceToAngebot(
  sequenceId: string,
  appointmentScheduledAt: Date,
): Promise<OutreachSequenceModel> {
  await prisma.outreachSequence.update({
    where: { id: sequenceId },
    data: { appointmentScheduledAt },
  });
  return advancePipelineStage(sequenceId, "ANGEBOT", appointmentScheduledAt);
}

/** One row of {@link listClosedSequences} - FR-013 archive. */
export type ClosedSequenceEntry = OutreachSequenceModel & {
  company: { id: string; name: string; location: string };
  closure: ClosureModel | null;
};

/**
 * Lists every closed (isActive=false) sequence for the FR-013 archive
 * (`/companies/closed`), including its company and Closure.
 */
export async function listClosedSequences(): Promise<ClosedSequenceEntry[]> {
  return prisma.outreachSequence.findMany({
    where: { isActive: false },
    include: {
      company: { select: { id: true, name: true, location: true } },
      closure: true,
    },
    orderBy: { updatedAt: "desc" },
  });
}

/**
 * Reads the pipeline board (FR-001): every active OutreachSequence, grouped
 * by currentStage into all six fixed PipelineStage buckets (empty stages
 * still render as empty columns), each carrying its company's active
 * Contact and most recent Vacancy so the board renders without a
 * second query per card (spec Edge Cases - "kein Ansprechpartner"/"keine
 * Vakanz" hint).
 */
export async function getActivePipelineBoard(): Promise<
  Record<PipelineStage, PipelineBoardEntry[]>
> {
  const sequences = await prisma.outreachSequence.findMany({
    // qualified: false excluded (specs/003 FR-001/US1 Acceptance #2) - an
    // excluded company has nothing left to do in the active pipeline; it
    // stays reachable via its own detail page and can be reopened (offen)
    // there if the exclusion was a mistake. `qualified: { not: false }`
    // would look equivalent but Prisma compiles that to standard SQL
    // three-valued-logic semantics (`column <> false`), which drops NULL
    // rows too (offen/undecided companies) - an explicit OR is required to
    // keep both `true` and `null` (only exclude the literal `false`).
    where: {
      isActive: true,
      OR: [{ company: { qualified: true } }, { company: { qualified: null } }],
    },
    include: {
      company: {
        include: {
          contacts: { where: { isActive: true }, take: 1 },
          vacancies: { orderBy: { onlineSince: "desc" }, take: 1 },
        },
      },
      connectionRequest: true,
      videoEvent: true,
    },
  });

  const board = Object.fromEntries(
    Object.values(PipelineStageEnum).map((stage) => [stage, []]),
  ) as unknown as Record<PipelineStage, PipelineBoardEntry[]>;

  for (const sequence of sequences) {
    board[sequence.currentStage].push({
      sequenceId: sequence.id,
      companyId: sequence.companyId,
      companyName: sequence.company.name,
      location: sequence.company.location,
      activeContactName: sequence.company.contacts[0]?.name ?? null,
      vacancyTitle: sequence.company.vacancies[0]?.title ?? null,
      qualified: sequence.company.qualified,
      connectionRequestSent: sequence.connectionRequest != null,
      connectionRequestAccepted:
        sequence.connectionRequest?.acceptedAt != null,
      videoViewed: sequence.videoEvent?.viewed ?? false,
      responded: sequence.respondedAt != null,
    });
  }

  return board;
}

/**
 * Steps the pipeline back one change: deletes the newest
 * PipelineStageChange row and restores `currentStage` from the one before
 * it. Used only by {@link undoLastStep} - a mis-recorded step is a data
 * entry error, not a business event, so it leaves no trace in the history
 * (and, more concretely, must not count toward Annahmequote or View Rate).
 */
async function revertLastStageChange(sequenceId: string): Promise<void> {
  const changes = await prisma.pipelineStageChange.findMany({
    where: { sequenceId },
    // cuid ids are time-ordered, which breaks ties on the day-precision
    // dates the UI writes.
    orderBy: [{ changedAt: "desc" }, { id: "desc" }],
    take: 2,
  });

  const [latest, previous] = changes;
  if (!latest) return;

  await prisma.$transaction([
    prisma.pipelineStageChange.delete({ where: { id: latest.id } }),
    prisma.outreachSequence.update({
      where: { id: sequenceId },
      data: { currentStage: previous?.stage ?? "RECHERCHIERT" },
    }),
  ]);
}

/**
 * Takes back the most recently recorded step of a sequence (FR-006-FR-010
 * in reverse) and returns which one it was, or `null` when there is nothing
 * to take back. See `src/lib/undo-step.ts` for the rule deciding that.
 *
 * Each branch is the plain inverse of the function that recorded the step:
 * remove the row that was written, then step the pipeline back.
 */
export async function undoLastStep(
  sequenceId: string,
): Promise<UndoableStep | null> {
  const sequence = await prisma.outreachSequence.findUnique({
    where: { id: sequenceId },
    include: {
      connectionRequest: true,
      videoEvent: true,
      closure: true,
      followUps: { orderBy: [{ sentAt: "desc" }, { id: "desc" }], take: 1 },
    },
  });
  if (!sequence) {
    throw new Error(`undoLastStep: sequence ${sequenceId} not found`);
  }

  const step = determineUndoableStep({
    isActive: sequence.isActive,
    hasClosure: sequence.closure != null,
    hasResponse: sequence.respondedAt != null,
    followUpCount: sequence.followUps.length,
    video: sequence.videoEvent
      ? { viewed: sequence.videoEvent.viewed }
      : null,
    connectionRequest: sequence.connectionRequest
      ? { accepted: sequence.connectionRequest.acceptedAt != null }
      : null,
  });
  if (!step) return null;

  switch (step) {
    case "RESPONSE":
      await prisma.outreachSequence.update({
        where: { id: sequenceId },
        data: { respondedAt: null, respondedVia: null },
      });
      await revertLastStageChange(sequenceId);
      break;

    case "FOLLOW_UP":
      // `followUps` is capped at one row above: the newest.
      await prisma.followUp.delete({
        where: { id: sequence.followUps[0].id },
      });
      break;

    case "VIDEO_VIEWED":
      await prisma.videoEvent.update({
        where: { sequenceId },
        data: { viewed: false, viewDurationSeconds: null },
      });
      break;

    case "VIDEO_SENT":
      await prisma.videoEvent.delete({ where: { sequenceId } });
      await revertLastStageChange(sequenceId);
      break;

    case "CONNECTION_REQUEST_ACCEPTED":
      await prisma.connectionRequest.update({
        where: { sequenceId },
        data: { acceptedAt: null },
      });
      await revertLastStageChange(sequenceId);
      break;

    case "CONNECTION_REQUEST_SENT":
      await prisma.connectionRequest.delete({ where: { sequenceId } });
      await revertLastStageChange(sequenceId);
      break;
  }

  return step;
}
