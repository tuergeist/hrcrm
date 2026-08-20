/**
 * Draft outreach texts for the "Vorschlag" button on the company detail
 * page. Pure and deterministic - no LLM, no network: the operator gets a
 * filled-in starting point and edits it before sending.
 */

/** LinkedIn's character cap on the note attached to a connection request. */
export const LINKEDIN_NOTE_LIMIT = 300;

/** Signs the drafts. One person, not the company - the note is personal. */
export const SENDER_NAME = "Anne Becker";

export type OutreachChannel = "LINKEDIN" | "EMAIL";

export type OutreachMessageInput = {
  channel: OutreachChannel;
  companyName: string;
  contactName: string | null;
  vacancyTitle: string | null;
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

const ACADEMIC_TITLES = /^(dr|prof|dipl|-ing|ing|mag|med)\.?$/i;

/**
 * Last name out of a stored full name. Name particles ("von", "van") stay
 * with the last name; academic titles are dropped.
 */
function lastName(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((part) => !ACADEMIC_TITLES.test(part));
  if (parts.length <= 1) return parts[0] ?? fullName.trim();

  const particle = parts.at(-2);
  const isParticle = particle != null && /^[a-zäöüß]/.test(particle);
  return isParticle ? `${particle} ${parts.at(-1)}` : (parts.at(-1) as string);
}

/**
 * Salutation stays "Herr/Frau" on purpose: the CRM stores a name, not a
 * form of address, and guessing one from a first name gets it wrong. The
 * operator, who has the LinkedIn profile open, strikes the wrong half.
 */
function greeting(contactName: string | null): string {
  return contactName ? `Hallo Herr/Frau ${lastName(contactName)},` : "Hallo,";
}

/** Job title as a person would say it: no "(m/w/d)", no double spaces. */
function readableTitle(title: string): string {
  return title
    .replace(/\((?:[mwdxa](?:\s*\/\s*|\s+)){1,3}[mwdxa]\)/gi, "")
    .replace(/\((?:all genders|divers|gn)\)/gi, "")
    .replace(/[mwd]\s*\/\s*[mwd]\s*\/\s*[mwd]/gi, "")
    .replace(/\s*[-–]\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Shortens an unwieldy title at a natural break so the note still fits. */
function shortTitle(title: string): string {
  const readable = readableTitle(title);
  if (readable.length <= 45) return readable;

  const cut = readable.slice(0, 45);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).replace(
    /\s*[-–,:]\s*$/,
    "",
  );
}

function hookLine(
  companyName: string,
  vacancyTitle: string | null,
  short: boolean,
): string {
  if (!vacancyTitle) {
    return `ich bin über die offenen Stellen bei ${companyName} gestolpert.`;
  }
  const title = short ? shortTitle(vacancyTitle) : readableTitle(vacancyTitle);
  return `ich bin über eure Anzeige für ${title} gestolpert.`;
}

const SELF_INTRO =
  "Ich mache Recruiting für Mittelständler in der Region und schaue mir sowas beruflich zu genau an.";

const SIGN_OFF = `Viele Grüße, ${SENDER_NAME}`;

/**
 * Connection-request note: context and the ask, no pitch (readme.md §4).
 * The video is deliberately not mentioned - it follows after the
 * connection is accepted (readme.md §5). How long the posting has been
 * online is left out too; it reads as surveillance in a first message.
 *
 * Built in four variants, each shorter than the one before, so a long name
 * or job title costs context - never the greeting or the ask.
 */
function linkedInNote(input: OutreachMessageInput): string {
  const { companyName, contactName, vacancyTitle } = input;
  const hello = greeting(contactName);
  const ask = "Würde mich freuen, in Kontakt zu bleiben.";

  const variants = [
    [hello, `${hookLine(companyName, vacancyTitle, false)} ${SELF_INTRO}`, ask, SIGN_OFF],
    [hello, `${hookLine(companyName, vacancyTitle, true)} ${SELF_INTRO}`, ask, SIGN_OFF],
    [hello, hookLine(companyName, vacancyTitle, true), ask, SIGN_OFF],
    [hello, ask, SIGN_OFF],
  ];

  const body = variants
    .map((parts) => parts.join("\n"))
    .find((text) => text.length <= LINKEDIN_NOTE_LIMIT);

  return body ?? [hello, ask, SIGN_OFF].join("\n").slice(0, LINKEDIN_NOTE_LIMIT);
}

function emailSubject(input: OutreachMessageInput): string {
  return input.vacancyTitle
    ? `Eure Anzeige für ${readableTitle(input.vacancyTitle)}`
    : `Eure offenen Stellen bei ${input.companyName}`;
}

/**
 * E-Mail draft. Same voice as the note, but it may say why it's worth a
 * reply, and it carries the Art. 14 DSGVO notice due at first contact
 * (readme.md "Rahmen").
 */
function emailBody(input: OutreachMessageInput): string {
  return [
    greeting(input.contactName),
    "",
    `${hookLine(input.companyName, input.vacancyTitle, false)} ${SELF_INTRO}`,
    "",
    "An eurer Anzeige ist mir eine Sache aufgefallen, die euch vermutlich Bewerbungen kostet. Ich kann das in 90 Sekunden per Video zeigen — sagt einfach Bescheid.",
    "",
    SIGN_OFF,
    "",
    "Eure Kontaktdaten stammen aus der öffentlichen Stellenanzeige. Infos nach Art. 14 DSGVO: [Link zur Datenschutzinformation]",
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
