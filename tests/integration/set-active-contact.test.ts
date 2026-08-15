import { afterEach, describe, expect, it } from "vitest";
import { setActiveContact } from "../../src/server/db/outreach-sequence";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("setActiveContact", () => {
  afterEach(async () => {
    await resetDb("Contact", "Company");
  });

  it("rejects a contactId that doesn't belong to companyId", async () => {
    const companyA = await prisma.company.create({
      data: { name: "Firma A", location: "Berlin", source: "BA" },
    });
    const companyB = await prisma.company.create({
      data: { name: "Firma B", location: "Berlin", source: "BA" },
    });
    const contactB = await prisma.contact.create({
      data: {
        companyId: companyB.id,
        name: "Kontakt B",
        position: "Einkauf",
        linkedinUrl: "https://linkedin.com/in/kontakt-b",
      },
    });

    await expect(
      setActiveContact(companyA.id, contactB.id),
    ).rejects.toThrow();
  });

  it("sets exactly one active contact per company, flipping the previous one", async () => {
    const company = await prisma.company.create({
      data: { name: "Firma C", location: "Berlin", source: "BA" },
    });
    const c1 = await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Kontakt 1",
        position: "HR",
        linkedinUrl: "https://linkedin.com/in/kontakt-1",
        isActive: true,
      },
    });
    const c2 = await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Kontakt 2",
        position: "Vertrieb",
        linkedinUrl: "https://linkedin.com/in/kontakt-2",
      },
    });

    await setActiveContact(company.id, c2.id);

    const foundC1 = await prisma.contact.findUniqueOrThrow({
      where: { id: c1.id },
    });
    const foundC2 = await prisma.contact.findUniqueOrThrow({
      where: { id: c2.id },
    });
    expect(foundC1.isActive).toBe(false);
    expect(foundC2.isActive).toBe(true);
  });
});
