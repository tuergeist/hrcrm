import { afterEach, describe, expect, it } from "vitest";
import { setQualification } from "../../src/server/db/company";
import { prisma } from "../../src/server/db/client";
import { resetDb } from "./helpers/reset-db";

describe("setQualification", () => {
  afterEach(async () => {
    await resetDb("Company");
  });

  it("throws when qualified=false without an exclusionReason", async () => {
    const company = await prisma.company.create({
      data: { name: "Acme GmbH", location: "Berlin", source: "BA" },
    });

    await expect(setQualification(company.id, false)).rejects.toThrow();
  });

  it("persists qualified=false together with the exclusionReason", async () => {
    const company = await prisma.company.create({
      data: { name: "Beta AG", location: "München", source: "BA" },
    });

    await setQualification(company.id, false, "KONZERN");

    const found = await prisma.company.findUniqueOrThrow({
      where: { id: company.id },
    });
    expect(found.qualified).toBe(false);
    expect(found.exclusionReason).toBe("KONZERN");
  });

  it("clears a prior exclusionReason when qualified=true", async () => {
    const company = await prisma.company.create({
      data: { name: "Gamma OHG", location: "Köln", source: "BA" },
    });
    await setQualification(company.id, false, "SONSTIGES", "Zu klein");

    await setQualification(company.id, true);

    const found = await prisma.company.findUniqueOrThrow({
      where: { id: company.id },
    });
    expect(found.qualified).toBe(true);
    expect(found.exclusionReason).toBeNull();
  });

  it("resets to offen (qualified=null) and clears any prior exclusionReason/note", async () => {
    const company = await prisma.company.create({
      data: { name: "Delta KG", location: "Bremen", source: "BA" },
    });
    await setQualification(company.id, false, "KONZERN", "Teil eines Konzerns");

    await setQualification(company.id, null);

    const found = await prisma.company.findUniqueOrThrow({
      where: { id: company.id },
    });
    expect(found.qualified).toBeNull();
    expect(found.exclusionReason).toBeNull();
    expect(found.exclusionReasonNote).toBeNull();
  });
});
