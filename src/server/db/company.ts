import type { ExclusionReason } from "../../generated/prisma/enums";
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

/**
 * Sets a company's qualification decision (FR-004). Enforces the one
 * invariant Prisma's schema can't express as a DB constraint: `qualified =
 * false` requires an `exclusionReason` (data-model.md "Company").
 * `qualified = true` clears any prior exclusion reason/note.
 */
export async function setQualification(
  companyId: string,
  qualified: boolean,
  exclusionReason?: ExclusionReason,
  exclusionReasonNote?: string,
): Promise<CompanyModel> {
  if (!qualified && !exclusionReason) {
    throw new Error(
      "setQualification: exclusionReason is required when qualified is false",
    );
  }

  return prisma.company.update({
    where: { id: companyId },
    data: {
      qualified,
      exclusionReason: qualified ? null : exclusionReason,
      exclusionReasonNote: qualified ? null : (exclusionReasonNote ?? null),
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
