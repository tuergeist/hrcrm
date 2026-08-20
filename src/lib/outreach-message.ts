/**
 * Draft texts for the four steps of the outreach sequence, behind the
 * "Vorschlag" buttons in the UI. Pure and deterministic - no LLM, no
 * network: the operator gets a filled-in starting point and edits it.
 *
 * The wording follows the sequence templates the agency works with. Only
 * three things vary per company: the name, the role, and the observation -
 * everything else is fixed voice, which is why it lives in code and not in
 * a prompt.
 */

/** LinkedIn's character cap on the note attached to a connection request. */
export const LINKEDIN_NOTE_LIMIT = 300;

/** Signs the drafts. One person, not the company - the messages are personal. */
export const SENDER_NAME = "Anne Becker";

const SENDER_FIRST_NAME = SENDER_NAME.split(" ")[0];

export type OutreachChannel = "LINKEDIN" | "EMAIL";

/** The four contacts of the sequence; after the fourth it stops. */
export type OutreachStep =
  | "CONNECTION_REQUEST"
  | "VIDEO_MESSAGE"
  | "FOLLOW_UP_1"
  | "FOLLOW_UP_2";

export type OutreachMessageInput = {
  step: OutreachStep;
  channel: OutreachChannel;
  companyName: string;
  contactName: string | null;
  vacancyTitle: string | null;
  /** VIDEO_MESSAGE: the Loom link; a placeholder stands in while it's empty. */
  loomUrl?: string | null;
  /** FOLLOW_UP_1: the new thought - the one thing that makes it not a reminder. */
  observation?: string | null;
  /** FOLLOW_UP_2: where the whitepaper lives. */
  whitepaperUrl?: string | null;
};

export type OutreachMessage = {
  /** E-Mail subject; `null` on LinkedIn (a message has no subject). */
  subject: string | null;
  body: string;
  /** Character cap the UI counts against; `null` when unlimited. */
  limit: number | null;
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

const SELF_INTRO =
  "Ich mache Recruiting für Mittelständler in der Region und schaue mir sowas beruflich zu genau an.";

/**
 * Placeholders the operator has to replace. Kept in square brackets so an
 * unfilled one is obvious in the copied text.
 */
const LOOM_PLACEHOLDER = "[Loom-Link]";
const OBSERVATION_PLACEHOLDER =
  "[eine Zahl oder Beobachtung, die für die Rolle neu ist]";
const WHITEPAPER_PLACEHOLDER = "[Link zum Whitepaper]";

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

/** "eure Anzeige für X" / "eure offenen Stellen bei Y". */
function postingLabel(input: OutreachMessageInput): string {
  return input.vacancyTitle
    ? `eure Anzeige für ${readableTitle(input.vacancyTitle)}`
    : `eure offenen Stellen bei ${input.companyName}`;
}

/** The same label after "zu": "zu eurer Anzeige für X". */
function postingLabelDative(input: OutreachMessageInput): string {
  return input.vacancyTitle
    ? `eurer Anzeige für ${readableTitle(input.vacancyTitle)}`
    : `euren offenen Stellen bei ${input.companyName}`;
}

/**
 * Step 1, the connection-request note: context and the ask, no pitch. The
 * video is deliberately not mentioned - it follows after the connection is
 * accepted. How long the posting has been online is left out too; it reads
 * as surveillance in a first message.
 *
 * Built in four variants, each shorter than the one before, so a long name
 * or job title costs context - never the greeting or the ask.
 */
function connectionRequestNote(
  input: OutreachMessageInput,
  separator: string,
): string {
  const { companyName, contactName, vacancyTitle } = input;
  const hello = greeting(contactName);
  const ask = "Würde mich freuen, in Kontakt zu bleiben.";
  const signOff = `Viele Grüße, ${SENDER_NAME}`;

  const variants = [
    [hello, `${hookLine(companyName, vacancyTitle, false)} ${SELF_INTRO}`, ask, signOff],
    [hello, `${hookLine(companyName, vacancyTitle, true)} ${SELF_INTRO}`, ask, signOff],
    [hello, hookLine(companyName, vacancyTitle, true), ask, signOff],
    [hello, ask, signOff],
  ];

  const body = variants
    .map((parts) => parts.join(separator))
    .find((text) => text.length <= LINKEDIN_NOTE_LIMIT || separator !== "\n");

  return (
    body ?? [hello, ask, signOff].join(separator).slice(0, LINKEDIN_NOTE_LIMIT)
  );
}

/**
 * Step 2, the message carrying the Loom link. It sells the click, not the
 * service - the video does the rest.
 */
function videoMessage(input: OutreachMessageInput): string {
  const link = input.loomUrl?.trim() || LOOM_PLACEHOLDER;

  return [
    "Danke fürs Vernetzen! Ich habe mir eure Anzeige nochmal in Ruhe angesehen und statt einer langen Nachricht 90 Sekunden aufgenommen — ist konkret am Text, kein Verkaufsvideo:",
    link,
    `Beste Grüße, ${SENDER_FIRST_NAME}`,
  ].join("\n");
}

/** Step 3, day 4: a new thought, not a reminder that the video exists. */
function followUpOne(input: OutreachMessageInput): string {
  const observation = input.observation?.trim() || OBSERVATION_PLACEHOLDER;

  return [
    greeting(input.contactName),
    `noch ein Gedanke zur Anzeige: ${observation} Falls ihr ohnehin schon in Gesprächen seid, ignorieren Sie mich einfach. Falls nicht, schicke ich Ihnen gern meinen Leitfaden dazu.`,
    `Beste Grüße, ${SENDER_FIRST_NAME}`,
  ].join("\n");
}

/** Step 4, day 10: closes for real. That is why it gets answered. */
function followUpTwo(input: OutreachMessageInput): string {
  const link = input.whitepaperUrl?.trim() || WHITEPAPER_PLACEHOLDER;

  return [
    greeting(input.contactName),
    `ich lasse es damit gut sein — Sie haben Wichtigeres zu tun. Der Leitfaden liegt hier, falls die Stelle in ein paar Wochen noch offen ist: ${link}. Wenn es soweit ist, melden Sie sich einfach. Alles Gute für die Suche!`,
    `Beste Grüße, ${SENDER_FIRST_NAME}`,
  ].join("\n");
}

function subjectFor(input: OutreachMessageInput): string {
  const posting = postingLabel(input);

  switch (input.step) {
    case "CONNECTION_REQUEST":
      return `${posting[0].toUpperCase()}${posting.slice(1)}`;
    case "VIDEO_MESSAGE":
      return `90 Sekunden zu ${postingLabelDative(input)}`;
    case "FOLLOW_UP_1":
      return `Noch ein Gedanke zu ${postingLabelDative(input)}`;
    case "FOLLOW_UP_2":
      return `Letzte Nachricht zu ${postingLabelDative(input)}`;
  }
}

function bodyFor(input: OutreachMessageInput): string {
  switch (input.step) {
    case "CONNECTION_REQUEST":
      return connectionRequestNote(input, "\n");
    case "VIDEO_MESSAGE":
      return videoMessage(input);
    case "FOLLOW_UP_1":
      return followUpOne(input);
    case "FOLLOW_UP_2":
      return followUpTwo(input);
  }
}

export function buildOutreachMessage(
  input: OutreachMessageInput,
): OutreachMessage {
  // Only the LinkedIn connection note is capped; a LinkedIn DM and an
  // e-mail are not.
  const limit =
    input.step === "CONNECTION_REQUEST" && input.channel === "LINKEDIN"
      ? LINKEDIN_NOTE_LIMIT
      : null;

  // The e-mail variant of step 1 keeps the note's wording but breathes:
  // blank lines between the parts instead of the note's tight line breaks.
  const body =
    input.step === "CONNECTION_REQUEST" && input.channel === "EMAIL"
      ? connectionRequestNote(input, "\n\n")
      : bodyFor(input);

  return {
    subject: input.channel === "EMAIL" ? subjectFor(input) : null,
    body,
    limit,
  };
}
