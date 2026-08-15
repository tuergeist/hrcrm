import { afterEach, describe, expect, it } from "vitest";
import { createCompanyWithVacancy } from "../../src/server/db/company";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("createCompanyWithVacancy", () => {
  afterEach(async () => {
    await resetDb(
      "PipelineStageChange",
      "OutreachSequence",
      "Vacancy",
      "Company",
    );
  });

  it("creates Company + Vacancy + an active OutreachSequence at RECHERCHIERT with its initial PipelineStageChange", async () => {
    const company = await createCompanyWithVacancy({
      name: "Zeta GmbH",
      location: "Stuttgart",
      source: "SONSTIGE",
      sourceNote: "Kaltakquise",
      vacancy: {
        title: "Monteur (m/w/d)",
        onlineSince: new Date("2026-07-01"),
        listingUrl: "https://example.com/zeta-monteur",
      },
    });

    expect(company.name).toBe("Zeta GmbH");

    const vacancies = await prisma.vacancy.findMany({
      where: { companyId: company.id },
    });
    expect(vacancies).toHaveLength(1);
    expect(vacancies[0].title).toBe("Monteur (m/w/d)");

    const sequences = await prisma.outreachSequence.findMany({
      where: { companyId: company.id },
    });
    expect(sequences).toHaveLength(1);
    expect(sequences[0].sequenceNumber).toBe(1);
    expect(sequences[0].currentStage).toBe("RECHERCHIERT");
    expect(sequences[0].isActive).toBe(true);

    const changes = await prisma.pipelineStageChange.findMany({
      where: { sequenceId: sequences[0].id },
    });
    expect(changes).toHaveLength(1);
    expect(changes[0].stage).toBe("RECHERCHIERT");
  });
});
