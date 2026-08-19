import type {
  CompanySource,
  ExclusionReason,
} from "../../generated/prisma/enums";
import type { CompanyModel } from "../../generated/prisma/models/Company";
import type { CompanyGetPayload } from "../../generated/prisma/models/Company";
import { prisma } from "./client";

const companyDetailInclude = {
  vacancies: true,
  contacts: true,
  sequences: {
    include: {
      stageChanges: true,
      connectionRequest: true,
      videoEvent: true,
      followUps: true,
      closure: true,
    },
  },
} as const;

type CompanyDetailRow = CompanyGetPayload<{
  include: typeof companyDetailInclude;
}>;

export type CompanyDetail = Omit<CompanyDetailRow, "sequences"> & {
  activeSequence: CompanyDetailRow["sequences"][number] | null;
  closedSequences: CompanyDetailRow["sequences"];
};

/** Input for {@link createCompanyWithVacancy} (contracts/server-actions.md `/companies/new`). */
export type CreateCompanyWithVacancyInput = {
  name: string;
  location: string;
  source: CompanySource;
  website?: string;
  employeeCountEstimate?: number;
  sourceNote?: string;
  vacancy: {
    title: string;
    onlineSince: Date;
    listingUrl: string;
  };
};

/**
 * Manually captures a company + its first vacancy + an active
 * OutreachSequence at RECHERCHIERT (sequenceNumber 1) with its initial
 * PipelineStageChange, in one nested create (FR-003). This is the "out of
 * scope, no invariant beyond FK integrity" path
 * specs/001-crm-datenmodell/contracts/service-layer.md already documents -
 * not a call to startOutreachSequence, since a brand-new company can never
 * collide with an existing sequenceNumber.
 */
export async function createCompanyWithVacancy(
  input: CreateCompanyWithVacancyInput,
): Promise<CompanyModel> {
  const startedAt = new Date();

  return prisma.company.create({
    data: {
      name: input.name,
      location: input.location,
      source: input.source,
      website: input.website,
      employeeCountEstimate: input.employeeCountEstimate,
      sourceNote: input.sourceNote,
      vacancies: {
        create: [
          {
            title: input.vacancy.title,
            onlineSince: input.vacancy.onlineSince,
            listingUrl: input.vacancy.listingUrl,
          },
        ],
      },
      sequences: {
        create: {
          sequenceNumber: 1,
          currentStage: "RECHERCHIERT",
          isActive: true,
          startedAt,
          stageChanges: {
            create: { stage: "RECHERCHIERT", changedAt: startedAt },
          },
        },
      },
    },
  });
}

/**
 * Sets a company's qualification decision (FR-004): true (qualifiziert),
 * false (ausgeschlossen), or null (offen - resets a prior decision).
 * Enforces the one invariant Prisma's schema can't express as a DB
 * constraint: `qualified = false` requires an `exclusionReason`
 * (data-model.md "Company"). Any other value (true or null) clears a prior
 * exclusion reason/note - there's no such thing as a qualified or
 * undecided company with a leftover exclusion reason.
 */
export async function setQualification(
  companyId: string,
  qualified: boolean | null,
  exclusionReason?: ExclusionReason,
  exclusionReasonNote?: string,
): Promise<CompanyModel> {
  if (qualified === false && !exclusionReason) {
    throw new Error(
      "setQualification: exclusionReason is required when qualified is false",
    );
  }

  return prisma.company.update({
    where: { id: companyId },
    data: {
      qualified,
      exclusionReason: qualified === false ? exclusionReason : null,
      exclusionReasonNote:
        qualified === false ? (exclusionReasonNote ?? null) : null,
    },
  });
}

/**
 * Reads one company's full detail view (FR-002): Firmen-, Vakanz-,
 * Kontaktdaten, the (at most one) active sequence with its full
 * Stufenverlauf/ConnectionRequest/VideoEvent/FollowUps, and separately every
 * prior closed sequence (FR-017 - "vorherige Sequenz-Historie bleibt
 * sichtbar" after a reopen). Throws if companyId doesn't exist.
 */
export async function getCompanyDetail(
  companyId: string,
): Promise<CompanyDetail> {
  const company = await prisma.company.findUniqueOrThrow({
    where: { id: companyId },
    include: companyDetailInclude,
  });

  const { sequences, ...rest } = company;

  return {
    ...rest,
    activeSequence: sequences.find((s) => s.isActive) ?? null,
    closedSequences: sequences.filter((s) => !s.isActive),
  };
}
