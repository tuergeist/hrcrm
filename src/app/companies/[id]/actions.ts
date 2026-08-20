"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Channel, ClosureResult, ExclusionReason } from "@/generated/prisma/enums";
import { setQualification } from "@/server/db/company";
import {
  createContact,
  updateContact as updateContactRow,
} from "@/server/db/contact";
import {
  closeSequence,
  recordResponse,
  scheduleAppointmentAndAdvanceToAngebot,
  setActiveContact,
  startOutreachSequence,
  undoLastStep,
} from "@/server/db/outreach-sequence";
import {
  recordConnectionRequestAccepted,
  recordConnectionRequestSent,
} from "@/server/db/connection-request";
import { recordVideoSent, recordVideoViewed } from "@/server/db/video-event";

function optional(value: FormDataEntryValue | null): string | undefined {
  const str = typeof value === "string" ? value.trim() : "";
  return str.length > 0 ? str : undefined;
}

const qualificationSchema = z.object({
  qualified: z.enum(["OFFEN", "QUALIFIZIERT", "AUSGESCHLOSSEN"]),
  exclusionReason: z.enum(ExclusionReason).optional(),
  exclusionReasonNote: z.string().optional(),
});

/**
 * FR-005: sets or clears a company's qualification decision - three
 * distinct actions (button group in the UI, not an independent
 * qualified/exclusionReason pair), so a company can never end up
 * "qualifiziert" or "offen" while still carrying a leftover
 * exclusionReason from a previous decision.
 */
export async function setCompanyQualification(
  companyId: string,
  formData: FormData,
): Promise<void> {
  const parsed = qualificationSchema.parse({
    qualified: formData.get("qualified"),
    exclusionReason: optional(formData.get("exclusionReason")),
    exclusionReasonNote: optional(formData.get("exclusionReasonNote")),
  });

  const qualified =
    parsed.qualified === "OFFEN"
      ? null
      : parsed.qualified === "QUALIFIZIERT"
        ? true
        : false;

  await setQualification(
    companyId,
    qualified,
    parsed.exclusionReason,
    parsed.exclusionReasonNote,
  );

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
  revalidatePath("/today");
}

const contactFieldsSchema = z.object({
  name: z.string().min(1),
  position: z.string().min(1),
  linkedinUrl: z.string().min(1),
  email: z.string().optional(),
  phone: z.string().optional(),
  isManagingDirector: z.enum(["on"]).optional(),
});

function parseContactFields(formData: FormData) {
  const parsed = contactFieldsSchema.parse({
    name: formData.get("name"),
    position: formData.get("position"),
    linkedinUrl: formData.get("linkedinUrl"),
    email: optional(formData.get("email")),
    phone: optional(formData.get("phone")),
    isManagingDirector: optional(formData.get("isManagingDirector")),
  });

  return {
    name: parsed.name,
    position: parsed.position,
    linkedinUrl: parsed.linkedinUrl,
    email: parsed.email,
    phone: parsed.phone,
    isManagingDirector: parsed.isManagingDirector === "on",
  };
}

/** FR-004: adds a contact to a company. */
export async function addContact(
  companyId: string,
  formData: FormData,
): Promise<void> {
  await createContact(companyId, parseContactFields(formData));
  revalidatePath(`/companies/${companyId}`);
}

/** FR-004: edits an existing contact's captured fields. */
export async function updateContact(
  companyId: string,
  contactId: string,
  formData: FormData,
): Promise<void> {
  await updateContactRow(contactId, parseContactFields(formData));
  revalidatePath(`/companies/${companyId}`);
}

/** FR-004: sets the one active contact for a company. */
export async function setActiveContactAction(
  companyId: string,
  contactId: string,
): Promise<void> {
  await setActiveContact(companyId, contactId);
  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
}

const connectionRequestSchema = z.object({
  requestedAt: z.coerce.date(),
  channel: z.enum(Channel),
});

/** FR-006: records that a Vernetzungsanfrage was sent. */
export async function sendConnectionRequest(
  companyId: string,
  sequenceId: string,
  formData: FormData,
): Promise<void> {
  const parsed = connectionRequestSchema.parse({
    requestedAt: formData.get("requestedAt"),
    channel: formData.get("channel"),
  });

  await recordConnectionRequestSent(
    sequenceId,
    parsed.requestedAt,
    parsed.channel,
  );

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
}

const acceptConnectionRequestSchema = z.object({
  acceptedAt: z.coerce.date(),
});

/** FR-006: records that a sent Vernetzungsanfrage was accepted. */
export async function acceptConnectionRequest(
  companyId: string,
  sequenceId: string,
  formData: FormData,
): Promise<void> {
  const parsed = acceptConnectionRequestSchema.parse({
    acceptedAt: formData.get("acceptedAt"),
  });

  await recordConnectionRequestAccepted(sequenceId, parsed.acceptedAt);

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
}

const sendVideoSchema = z.object({
  hook: z.string().min(1),
  loomUrl: z.string().min(1),
  sentAt: z.coerce.date(),
  channel: z.enum(Channel),
});

/** FR-007: records that the Loom video was sent. */
export async function sendVideo(
  companyId: string,
  sequenceId: string,
  formData: FormData,
): Promise<void> {
  const parsed = sendVideoSchema.parse({
    hook: formData.get("hook"),
    loomUrl: formData.get("loomUrl"),
    sentAt: formData.get("sentAt"),
    channel: formData.get("channel"),
  });

  await recordVideoSent(
    sequenceId,
    parsed.hook,
    parsed.loomUrl,
    parsed.sentAt,
    parsed.channel,
  );

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
}

const recordVideoViewSchema = z.object({
  viewDurationSeconds: z.coerce.number().int().min(0),
});

/** FR-008: records that the sent video was viewed. */
export async function recordVideoView(
  companyId: string,
  sequenceId: string,
  formData: FormData,
): Promise<void> {
  const parsed = recordVideoViewSchema.parse({
    viewDurationSeconds: formData.get("viewDurationSeconds"),
  });

  await recordVideoViewed(sequenceId, parsed.viewDurationSeconds);

  revalidatePath(`/companies/${companyId}`);
}

const recordCompanyResponseSchema = z.object({
  respondedAt: z.coerce.date(),
  channel: z.enum(Channel),
});

/** FR-011: records that the company responded. */
export async function recordCompanyResponse(
  companyId: string,
  sequenceId: string,
  formData: FormData,
): Promise<void> {
  const parsed = recordCompanyResponseSchema.parse({
    respondedAt: formData.get("respondedAt"),
    channel: formData.get("channel"),
  });

  await recordResponse(sequenceId, parsed.respondedAt, parsed.channel);

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
  revalidatePath("/follow-ups");
}

const closeCompanySequenceSchema = z.object({
  result: z.enum(ClosureResult),
  closedAt: z.coerce.date(),
  appointmentScheduledAt: z.coerce.date().optional(),
});

/**
 * Closes a sequence with `result` (FR-012). For TERMIN, first sets
 * appointmentScheduledAt and advances the stage to ANGEBOT, then closes;
 * ABSAGE/KEINE_REAKTION close directly from whatever stage the sequence is
 * in (research.md §7).
 */
export async function closeCompanySequence(
  companyId: string,
  sequenceId: string,
  formData: FormData,
): Promise<void> {
  const parsed = closeCompanySequenceSchema.parse({
    result: formData.get("result"),
    closedAt: formData.get("closedAt"),
    appointmentScheduledAt: optional(formData.get("appointmentScheduledAt")),
  });

  if (parsed.result === "TERMIN") {
    if (!parsed.appointmentScheduledAt) {
      throw new Error(
        "closeCompanySequence: appointmentScheduledAt is required for result TERMIN",
      );
    }
    await scheduleAppointmentAndAdvanceToAngebot(
      sequenceId,
      parsed.appointmentScheduledAt,
    );
  }

  await closeSequence(sequenceId, parsed.result, parsed.closedAt);

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
  revalidatePath("/follow-ups");
  revalidatePath("/companies/closed");
}

/** FR-017: starts a fresh outreach sequence for a company whose prior one is closed. */
export async function reopenCompany(companyId: string): Promise<void> {
  await startOutreachSequence(companyId);

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
  revalidatePath("/companies/closed");
}

/**
 * Takes back the most recently recorded step of the sequence. Every step is
 * one click away from being recorded, so it has to be one click away from
 * being un-recorded - a misclick on "Annahme erfassen" would otherwise be
 * permanent and count toward the Annahmequote.
 */
export async function undoLastSequenceStep(
  companyId: string,
  sequenceId: string,
): Promise<void> {
  await undoLastStep(sequenceId);

  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/pipeline");
  revalidatePath("/follow-ups");
  revalidatePath("/today");
}
