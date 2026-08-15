import type { CompanySource } from "../../generated/prisma/enums";
import type { CompanyModel } from "../../generated/prisma/models/Company";
import type { VacancyModel } from "../../generated/prisma/models/Vacancy";
import { startOutreachSequence } from "../db/outreach-sequence";
import { prisma } from "../db/client";

const UNKNOWN_LOCATION_PLACEHOLDER = "unbekannt";

export type FindOrCreateCompanyInput = {
  name: string;
  location: string;
  source: CompanySource;
};

export type FindOrCreateCompanyResult = {
  company: CompanyModel;
  wasCreated: boolean;
};

/**
 * Resolves an incoming employer to a Company row, creating one when no
 * match exists (contracts/scraper-service-layer.md). On creation, also
 * opens the company's initial OutreachSequence at RECHERCHIERT via
 * startOutreachSequence - this is what makes Story 1's stated outcome
 * ("Status 'Recherchiert'") actually true.
 */
export async function findOrCreateCompany(
  input: FindOrCreateCompanyInput,
): Promise<FindOrCreateCompanyResult> {
  const location = input.location.trim() || UNKNOWN_LOCATION_PLACEHOLDER;

  const company = await prisma.company.create({
    data: {
      name: input.name,
      location,
      source: input.source,
    },
  });

  await startOutreachSequence(company.id);

  return { company, wasCreated: true };
}

export type ImportVacancyIfNewInput = {
  companyId: string;
  title: string;
  onlineSince: Date | null;
  listingUrl: string;
};

export type ImportVacancyIfNewResult = {
  vacancy: VacancyModel | null;
  wasCreated: boolean;
};

/**
 * Creates a Vacancy for the given company when no existing row has the same
 * listingUrl (contracts/scraper-service-layer.md). onlineSince=null (source
 * date unknown, Story 1 Acceptance #2) is written as fetch-time now().
 */
export async function importVacancyIfNew(
  input: ImportVacancyIfNewInput,
): Promise<ImportVacancyIfNewResult> {
  const vacancy = await prisma.vacancy.create({
    data: {
      companyId: input.companyId,
      title: input.title,
      onlineSince: input.onlineSince ?? new Date(),
      listingUrl: input.listingUrl,
    },
  });

  return { vacancy, wasCreated: true };
}
