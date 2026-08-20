/**
 * Draft outreach texts for the "Vorschlag" button on the company detail
 * page. Pure and deterministic - no LLM, no network: the operator gets a
 * filled-in starting point and edits it before sending.
 */

/** LinkedIn's character cap on the note attached to a connection request. */
export const LINKEDIN_NOTE_LIMIT = 300;

/** Signature used in the drafts; the operator overwrites it if needed. */
const SENDER = "people done right";

export type OutreachChannel = "LINKEDIN" | "EMAIL";

export type OutreachMessageInput = {
  channel: OutreachChannel;
  companyName: string;
  contactName: string | null;
  vacancyTitle: string | null;
  /** Days since the vacancy went online; `null` if unknown. */
  vacancyOnlineSinceDays: number | null;
};

export type OutreachMessage = {
  /** E-Mail subject; `null` for LinkedIn (a note has no subject). */
  subject: string | null;
  body: string;
  /** Character cap the UI counts against; `null` when unlimited. */
  limit: number | null;
  /** True where sending needs prior consent (§ 7 UWG) - cold e-mail. */
  consentWarning: boolean;
};

function greeting(contactName: string | null): string {
  return contactName ? `Guten Tag ${contactName},` : "Guten Tag,";
}

/** "Ihre Ausschreibung „X" ist mir aufgefallen[ - seit N Tagen online]." */
function vacancyLine(
  vacancyTitle: string,
  days: number | null,
  withAge: boolean,
): string {
  const age =
    withAge && days != null ? ` — sie ist seit ${days} Tagen online` : "";
  return `Ihre Ausschreibung „${vacancyTitle}“ ist mir aufgefallen${age}.`;
}

/**
 * Joins the parts that fit. Parts are dropped from the end of `optional`
 * first (least important first in that array), so a long name or job title
 * costs context, never the greeting or the actual ask.
 */
function fitToLimit(
  required: string[],
  optional: string[],
  limit: number,
): string {
  for (let keep = optional.length; keep >= 0; keep--) {
    const body = [required[0], ...optional.slice(0, keep), ...required.slice(1)]
      .filter((part) => part.length > 0)
      .join("\n");
    if (body.length <= limit) return body;
  }

  const fallback = required.filter((p) => p.length > 0).join("\n");
  return fallback.length <= limit ? fallback : fallback.slice(0, limit);
}

/**
 * Connection-request note: context and the ask, no pitch (readme.md §4).
 * The video is deliberately not mentioned - it follows after the
 * connection is accepted (readme.md §5).
 */
function linkedInNote(input: OutreachMessageInput): string {
  const { companyName, contactName, vacancyTitle, vacancyOnlineSinceDays } =
    input;

  const hook = vacancyTitle
    ? vacancyLine(vacancyTitle, vacancyOnlineSinceDays, true)
    : `Ich habe mir die offenen Stellen bei ${companyName} angesehen.`;
  const hookShort = vacancyTitle
    ? vacancyLine(vacancyTitle, vacancyOnlineSinceDays, false)
    : hook;

  const required = [
    greeting(contactName),
    "Ich würde mich gern mit Ihnen vernetzen.",
    `Viele Grüße\n${SENDER}`,
  ];

  // Longest variant first; each entry is dropped before the one above it.
  const withContext = fitToLimit(
    required,
    [hook, "Ich beschäftige mich mit Stellenbesetzung im Mittelstand."],
    LINKEDIN_NOTE_LIMIT,
  );
  if (withContext.includes(hook)) return withContext;

  return fitToLimit(required, [hookShort], LINKEDIN_NOTE_LIMIT);
}

function emailSubject(input: OutreachMessageInput): string {
  return input.vacancyTitle
    ? `Ihre Ausschreibung „${input.vacancyTitle}“`
    : `Ihre offenen Stellen bei ${input.companyName}`;
}

/**
 * E-Mail draft. Longer than the LinkedIn note and carries the Art. 14
 * DSGVO notice, which is due at first contact (readme.md "Rahmen").
 */
function emailBody(input: OutreachMessageInput): string {
  const { companyName, contactName, vacancyTitle, vacancyOnlineSinceDays } =
    input;

  const hook = vacancyTitle
    ? vacancyLine(vacancyTitle, vacancyOnlineSinceDays, true)
    : `Ich habe mir die offenen Stellen bei ${companyName} angesehen.`;

  return [
    greeting(contactName),
    "",
    hook,
    "",
    "Ich beschäftige mich mit Stellenbesetzung im Mittelstand und habe zu Ihrer Anzeige eine konkrete Beobachtung. Wenn es Sie interessiert, schicke ich Ihnen dazu ein kurzes Video von 90 Sekunden.",
    "",
    "Passt das für Sie?",
    "",
    `Viele Grüße\n${SENDER}`,
    "",
    "Ihre Kontaktdaten stammen aus Ihrer öffentlichen Stellenanzeige. Informationen nach Art. 14 DSGVO: [Link zur Datenschutzinformation]",
  ].join("\n");
}

export function buildOutreachMessage(
  input: OutreachMessageInput,
): OutreachMessage {
  if (input.channel === "EMAIL") {
    return {
      subject: emailSubject(input),
      body: emailBody(input),
      limit: null,
      consentWarning: true,
    };
  }

  return {
    subject: null,
    body: linkedInNote(input),
    limit: LINKEDIN_NOTE_LIMIT,
    consentWarning: false,
  };
}

/** Whole days between `onlineSince` and `now`; `null` if unparseable. */
export function daysOnline(
  onlineSince: string | Date | null | undefined,
  now: Date,
): number | null {
  if (!onlineSince) return null;
  const start = new Date(onlineSince);
  if (Number.isNaN(start.getTime())) return null;

  const days = Math.floor(
    (now.getTime() - start.getTime()) / (24 * 60 * 60 * 1000),
  );
  return days >= 0 ? days : null;
}
