import { afterEach, describe, expect, it } from "vitest";
import { createContact } from "../../src/server/db/contact";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("createContact", () => {
  afterEach(async () => {
    await resetDb("Contact", "Company");
  });

  it("creates a contact for a company; isActive defaults false", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });

    const contact = await createContact(company.id, {
      name: "Erika Mustermann",
      position: "HR Manager",
      linkedinUrl: "https://linkedin.com/in/erika",
      email: "erika@acme.example",
      phone: "+49 30 1234567",
      isManagingDirector: false,
    });

    expect(contact.companyId).toBe(company.id);
    expect(contact.name).toBe("Erika Mustermann");
    expect(contact.position).toBe("HR Manager");
    expect(contact.linkedinUrl).toBe("https://linkedin.com/in/erika");
    expect(contact.email).toBe("erika@acme.example");
    expect(contact.phone).toBe("+49 30 1234567");
    expect(contact.isManagingDirector).toBe(false);
    expect(contact.isActive).toBe(false);
  });
});
