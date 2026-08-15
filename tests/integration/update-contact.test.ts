import { afterEach, describe, expect, it } from "vitest";
import { updateContact } from "../../src/server/db/contact";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("updateContact", () => {
  afterEach(async () => {
    await resetDb("Contact", "Company");
  });

  it("updates name/position/linkedinUrl/email/phone/isManagingDirector on an existing contact", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });
    const contact = await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Erika Mustermann",
        position: "HR Manager",
        linkedinUrl: "https://linkedin.com/in/erika",
      },
    });

    const updated = await updateContact(contact.id, {
      name: "Erika Musterfrau",
      position: "Head of HR",
      linkedinUrl: "https://linkedin.com/in/erika-musterfrau",
      email: "erika@acme.example",
      phone: "+49 30 1234567",
      isManagingDirector: true,
    });

    expect(updated.id).toBe(contact.id);
    expect(updated.name).toBe("Erika Musterfrau");
    expect(updated.position).toBe("Head of HR");
    expect(updated.linkedinUrl).toBe(
      "https://linkedin.com/in/erika-musterfrau",
    );
    expect(updated.email).toBe("erika@acme.example");
    expect(updated.phone).toBe("+49 30 1234567");
    expect(updated.isManagingDirector).toBe(true);
  });

  it("does not touch isActive", async () => {
    const company = await prisma.company.create({
      data: { name: "Beta AG", location: "München", source: "BA" },
    });
    const contact = await prisma.contact.create({
      data: {
        companyId: company.id,
        name: "Max Mustermann",
        position: "Geschäftsführer",
        linkedinUrl: "https://linkedin.com/in/max",
        isActive: true,
      },
    });

    const updated = await updateContact(contact.id, {
      name: "Max Mustermann",
      position: "Geschäftsführer",
      linkedinUrl: "https://linkedin.com/in/max",
      isManagingDirector: true,
    });

    expect(updated.isActive).toBe(true);
  });
});
