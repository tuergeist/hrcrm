import type { ContactModel } from "../../generated/prisma/models/Contact";
import { prisma } from "./client";

/**
 * Sets exactly one active contact per company (FR-003, research.md §10).
 * Does not touch OutreachSequence/currentStage - a contact change is
 * independent of pipeline status (contracts/service-layer.md).
 */
export async function setActiveContact(
  companyId: string,
  contactId: string,
): Promise<ContactModel> {
  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
  });
  if (!contact || contact.companyId !== companyId) {
    throw new Error(
      `setActiveContact: contact ${contactId} does not belong to company ${companyId}`,
    );
  }

  const [, updated] = await prisma.$transaction([
    prisma.contact.updateMany({
      where: { companyId, id: { not: contactId }, isActive: true },
      data: { isActive: false },
    }),
    prisma.contact.update({
      where: { id: contactId },
      data: { isActive: true },
    }),
  ]);

  return updated;
}
