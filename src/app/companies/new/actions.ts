"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { CompanySource } from "@/generated/prisma/enums";
import { createCompanyWithVacancy } from "@/server/db/company";

const createCompanySchema = z.object({
  name: z.string().min(1),
  location: z.string().min(1),
  source: z.enum(CompanySource),
  website: z.string().optional(),
  employeeCountEstimate: z.coerce.number().int().optional(),
  sourceNote: z.string().optional(),
  vacancyTitle: z.string().min(1),
  vacancyOnlineSince: z.coerce.date(),
  vacancyListingUrl: z.string().min(1),
});

function optional(value: FormDataEntryValue | null): string | undefined {
  const str = typeof value === "string" ? value.trim() : "";
  return str.length > 0 ? str : undefined;
}

/**
 * Validates the Firma+Vakanz form and creates the company (FR-003), then
 * redirects to the new company's detail page.
 */
export async function createCompany(formData: FormData): Promise<void> {
  const parsed = createCompanySchema.parse({
    name: formData.get("name"),
    location: formData.get("location"),
    source: formData.get("source"),
    website: optional(formData.get("website")),
    employeeCountEstimate: optional(formData.get("employeeCountEstimate")),
    sourceNote: optional(formData.get("sourceNote")),
    vacancyTitle: formData.get("vacancyTitle"),
    vacancyOnlineSince: formData.get("vacancyOnlineSince"),
    vacancyListingUrl: formData.get("vacancyListingUrl"),
  });

  const company = await createCompanyWithVacancy({
    name: parsed.name,
    location: parsed.location,
    source: parsed.source,
    website: parsed.website,
    employeeCountEstimate: parsed.employeeCountEstimate,
    sourceNote: parsed.sourceNote,
    vacancy: {
      title: parsed.vacancyTitle,
      onlineSince: parsed.vacancyOnlineSince,
      listingUrl: parsed.vacancyListingUrl,
    },
  });

  redirect(`/companies/${company.id}`);
}
