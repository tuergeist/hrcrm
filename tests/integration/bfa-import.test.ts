import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import {
  findOrCreateCompany,
  importVacancyIfNew,
} from "../../src/server/bfa/import";
import { resetDb } from "./helpers/reset-db";

describe("bfa-import", () => {
  afterEach(async () => {
    await resetDb(
      "PipelineStageChange",
      "OutreachSequence",
      "Vacancy",
      "Company",
    );
  });

  describe("findOrCreateCompany", () => {
    it("creates a new Company with source=BA and its initial OutreachSequence at RECHERCHIERT when no match exists", async () => {
      const { company, wasCreated } = await findOrCreateCompany({
        name: "Acme GmbH",
        location: "Hamburg",
        source: "BA",
      });

      expect(wasCreated).toBe(true);
      expect(company.name).toBe("Acme GmbH");
      expect(company.location).toBe("Hamburg");
      expect(company.source).toBe("BA");

      const sequence = await prisma.outreachSequence.findFirst({
        where: { companyId: company.id },
      });
      expect(sequence).not.toBeNull();
      expect(sequence?.currentStage).toBe("RECHERCHIERT");
      expect(sequence?.isActive).toBe(true);
    });

    it("writes the placeholder 'unbekannt' when location is empty/whitespace-only", async () => {
      const { company } = await findOrCreateCompany({
        name: "Blank Location GmbH",
        location: "   ",
        source: "BA",
      });

      expect(company.location).toBe("unbekannt");
    });
  });

  describe("importVacancyIfNew", () => {
    it("creates a new Vacancy for a company when no existing row has the same listingUrl", async () => {
      const { company } = await findOrCreateCompany({
        name: "Beta AG",
        location: "München",
        source: "BA",
      });

      const { vacancy, wasCreated } = await importVacancyIfNew({
        companyId: company.id,
        title: "Elektroinstallateur/in",
        onlineSince: new Date("2026-05-01"),
        listingUrl: "https://www.arbeitsagentur.de/jobsuche/jobdetail/1",
      });

      expect(wasCreated).toBe(true);
      expect(vacancy?.title).toBe("Elektroinstallateur/in");
      expect(vacancy?.companyId).toBe(company.id);

      const stored = await prisma.vacancy.findMany({
        where: { companyId: company.id },
      });
      expect(stored).toHaveLength(1);
    });
  });
});
