import type { ExclusionReason } from "../../generated/prisma/enums";
import type { CompanyModel } from "../../generated/prisma/models/Company";
import { prisma } from "./client";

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
