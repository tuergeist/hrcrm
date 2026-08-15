import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("Company", () => {
  afterEach(async () => {
    await resetDb("Company");
  });

  it("persists a company and reads it back by id", async () => {
    const created = await prisma.company.create({
      data: {
        name: "Acme GmbH",
        website: "https://acme.example",
        location: "Berlin",
        employeeCountEstimate: 50,
        source: "BA",
      },
    });

    const found = await prisma.company.findUniqueOrThrow({
      where: { id: created.id },
    });

    expect(found).toMatchObject({
      name: "Acme GmbH",
      website: "https://acme.example",
      location: "Berlin",
      employeeCountEstimate: 50,
      source: "BA",
    });
  });

  it("persists sourceNote when source is SONSTIGE", async () => {
    const created = await prisma.company.create({
      data: {
        name: "Beta AG",
        location: "München",
        source: "SONSTIGE",
        sourceNote: "Empfehlung von Kunde X",
      },
    });

    const found = await prisma.company.findUniqueOrThrow({
      where: { id: created.id },
    });

    expect(found.sourceNote).toBe("Empfehlung von Kunde X");
  });

  it("lists companies via findMany", async () => {
    await prisma.company.create({
      data: { name: "Gamma OHG", location: "Köln", source: "BA" },
    });

    const all = await prisma.company.findMany();

    expect(all.length).toBeGreaterThan(0);
  });
});
