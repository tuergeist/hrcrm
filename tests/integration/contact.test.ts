import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("Contact", () => {
  afterEach(async () => {
    await resetDb("Contact", "Company");
  });

  it("creates two contacts for one company; isManagingDirector is settable", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });

    const c1 = await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Erika Mustermann",
        position: "HR Manager",
        linkedinUrl: "https://linkedin.com/in/erika",
        isManagingDirector: false,
      },
    });
    const c2 = await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Max Mustermann",
        position: "Geschäftsführer",
        linkedinUrl: "https://linkedin.com/in/max",
        isManagingDirector: true,
      },
    });

    expect(c1.isManagingDirector).toBe(false);
    expect(c2.isManagingDirector).toBe(true);
  });

  it("rejects a second active contact for the same company", async () => {
    const company = await prisma.company.create({
      data: { name: "Beta AG", location: "München", source: "BA" },
    });

    await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Erika Mustermann",
        position: "HR Manager",
        linkedinUrl: "https://linkedin.com/in/erika",
        isActive: true,
      },
    });

    await expect(
      prisma.contact.create({
        data: {
          companyId: company.id,
          name: "Max Mustermann",
          position: "Vertrieb",
          linkedinUrl: "https://linkedin.com/in/max",
          isActive: true,
        },
      }),
    ).rejects.toThrow();
  });
});
