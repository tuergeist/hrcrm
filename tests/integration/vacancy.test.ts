import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("Vacancy", () => {
  afterEach(async () => {
    await resetDb("Vacancy", "Company");
  });

  it("attaches two vacancies to one company, each individually retrievable", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });

    const v1 = await prisma.vacancy.create({
      data: {
        companyId: company.id,
        title: "Frontend Developer",
        onlineSince: new Date("2026-06-01"),
        listingUrl: "https://jobboerse.example/1",
      },
    });
    const v2 = await prisma.vacancy.create({
      data: {
        companyId: company.id,
        title: "Backend Developer",
        onlineSince: new Date("2026-06-05"),
        listingUrl: "https://jobboerse.example/2",
        screenshotUrl: "https://files.example/shot2.png",
      },
    });

    const withVacancies = await prisma.company.findUniqueOrThrow({
      where: { id: company.id },
      include: { vacancies: true },
    });

    expect(withVacancies.vacancies).toHaveLength(2);
    expect(withVacancies.vacancies.map((v) => v.id).sort()).toEqual(
      [v1.id, v2.id].sort(),
    );

    const foundV1 = await prisma.vacancy.findUniqueOrThrow({
      where: { id: v1.id },
    });
    expect(foundV1.title).toBe("Frontend Developer");
    expect(foundV1.companyId).toBe(company.id);
    expect(foundV1.screenshotUrl).toBeNull();
  });
});
