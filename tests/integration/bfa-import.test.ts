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

    it("returns the existing Company (wasCreated:false, no second sequence) on a case-insensitive/whitespace-normalized name+location match", async () => {
      const { company: original } = await findOrCreateCompany({
        name: "Gamma Solutions GmbH",
        location: "Berlin",
        source: "BA",
      });

      const { company: found, wasCreated } = await findOrCreateCompany({
        name: "  gamma solutions gmbh  ",
        location: "berlin",
        source: "BA",
      });

      expect(wasCreated).toBe(false);
      expect(found.id).toBe(original.id);

      const companies = await prisma.company.findMany({
        where: { name: { contains: "Gamma Solutions", mode: "insensitive" } },
      });
      expect(companies).toHaveLength(1);

      const sequences = await prisma.outreachSequence.findMany({
        where: { companyId: original.id },
      });
      expect(sequences).toHaveLength(1);
    });

    it("recognizes a manually-entered company (source != BA) as an existing match", async () => {
      const manual = await prisma.company.create({
        data: { name: "Delta Consulting", location: "Köln", source: "KARRIERESEITE" },
      });

      const { company: found, wasCreated } = await findOrCreateCompany({
        name: "Delta Consulting",
        location: "Köln",
        source: "BA",
      });

      expect(wasCreated).toBe(false);
      expect(found.id).toBe(manual.id);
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

    it("returns the existing Vacancy (wasCreated:false) when a listingUrl match already exists for that company", async () => {
      const { company } = await findOrCreateCompany({
        name: "Epsilon GmbH",
        location: "Bremen",
        source: "BA",
      });
      const listingUrl = "https://www.arbeitsagentur.de/jobsuche/jobdetail/dup";

      const first = await importVacancyIfNew({
        companyId: company.id,
        title: "Erste Anzeige",
        onlineSince: new Date("2026-05-01"),
        listingUrl,
      });
      const second = await importVacancyIfNew({
        companyId: company.id,
        title: "Erste Anzeige (erneuter Fund)",
        onlineSince: new Date("2026-05-01"),
        listingUrl,
      });

      expect(first.wasCreated).toBe(true);
      expect(second.wasCreated).toBe(false);
      expect(second.vacancy?.id).toBe(first.vacancy?.id);

      const stored = await prisma.vacancy.findMany({
        where: { companyId: company.id },
      });
      expect(stored).toHaveLength(1);
    });

    it("creates an additional Vacancy when the company matches but listingUrl differs", async () => {
      const { company } = await findOrCreateCompany({
        name: "Zeta GmbH",
        location: "Stuttgart",
        source: "BA",
      });

      await importVacancyIfNew({
        companyId: company.id,
        title: "Anzeige 1",
        onlineSince: new Date("2026-05-01"),
        listingUrl: "https://www.arbeitsagentur.de/jobsuche/jobdetail/z1",
      });
      await importVacancyIfNew({
        companyId: company.id,
        title: "Anzeige 2",
        onlineSince: new Date("2026-05-02"),
        listingUrl: "https://www.arbeitsagentur.de/jobsuche/jobdetail/z2",
      });

      const stored = await prisma.vacancy.findMany({
        where: { companyId: company.id },
      });
      expect(stored).toHaveLength(2);
    });
  });
});
