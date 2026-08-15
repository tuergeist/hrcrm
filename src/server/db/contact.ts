import type { ContactModel } from "../../generated/prisma/models/Contact";
import { prisma } from "./client";

/** Field set shared by {@link createContact} and {@link updateContact} (contracts/server-actions.md `/companies/[id]`). */
export type ContactFields = {
  name: string;
  position: string;
  linkedinUrl: string;
  email?: string;
  phone?: string;
  isManagingDirector: boolean;
};

/**
 * Creates a contact for a company (FR-004). Plain create, no cross-row
 * invariant - `isActive` defaults to `false` (only `setActiveContact`,
 * outreach-sequence.ts, is allowed to flip it).
 */
export async function createContact(
  companyId: string,
  data: ContactFields,
): Promise<ContactModel> {
  return prisma.contact.create({
    data: {
      companyId,
      name: data.name,
      position: data.position,
      linkedinUrl: data.linkedinUrl,
      email: data.email,
      phone: data.phone,
      isManagingDirector: data.isManagingDirector,
    },
  });
}

/**
 * Edits an existing contact's captured fields (FR-004 - correcting a
 * mistyped contact). Same field set as {@link createContact}; `isActive` is
 * deliberately not part of this call's payload, it stays controlled
 * exclusively by `setActiveContact` (outreach-sequence.ts).
 */
export async function updateContact(
  contactId: string,
  data: ContactFields,
): Promise<ContactModel> {
  return prisma.contact.update({
    where: { id: contactId },
    data: {
      name: data.name,
      position: data.position,
      linkedinUrl: data.linkedinUrl,
      email: data.email,
      phone: data.phone,
      isManagingDirector: data.isManagingDirector,
    },
  });
}
