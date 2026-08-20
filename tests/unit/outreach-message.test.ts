import { describe, expect, it } from "vitest";
import {
  LINKEDIN_NOTE_LIMIT,
  SENDER_NAME,
  buildOutreachMessage,
  type OutreachMessageInput,
} from "../../src/lib/outreach-message";

const base: OutreachMessageInput = {
  channel: "LINKEDIN",
  companyName: "Muster GmbH",
  contactName: "Anna Krüger",
  vacancyTitle: "Bilanzbuchhalter (m/w/d)",
};

describe("buildOutreachMessage — LinkedIn", () => {
  it("greets with the last name and leaves the salutation to the operator", () => {
    expect(buildOutreachMessage(base).body).toMatch(/^Hallo Herr\/Frau Krüger,/);
  });

  it("keeps a single-word contact name as-is", () => {
    const { body } = buildOutreachMessage({ ...base, contactName: "Krüger" });
    expect(body).toMatch(/^Hallo Herr\/Frau Krüger,/);
  });

  it("drops academic titles from the salutation", () => {
    const { body } = buildOutreachMessage({
      ...base,
      contactName: "Dr. Anna Krüger",
    });
    expect(body).toMatch(/^Hallo Herr\/Frau Krüger,/);
  });

  it("falls back to a nameless greeting without a contact", () => {
    const { body } = buildOutreachMessage({ ...base, contactName: null });
    expect(body).toMatch(/^Hallo,/);
  });

  it("names the vacancy without its gender marker", () => {
    const { body } = buildOutreachMessage(base);
    expect(body).toContain("eure Anzeige für Bilanzbuchhalter");
    expect(body).not.toContain("(m/w/d)");
  });

  it("does not mention how long the posting has been online", () => {
    expect(buildOutreachMessage(base).body).not.toMatch(/Tagen online/);
  });

  it("works without a vacancy at all", () => {
    const { body } = buildOutreachMessage({ ...base, vacancyTitle: null });
    expect(body).toContain("Muster GmbH");
  });

  it("asks to stay in touch and signs with the sender's name", () => {
    const { body } = buildOutreachMessage(base);
    expect(body).toContain("in Kontakt zu bleiben");
    expect(body.trimEnd().endsWith(`Viele Grüße, ${SENDER_NAME}`)).toBe(true);
  });

  it("reports the LinkedIn note limit and has no subject", () => {
    const message = buildOutreachMessage(base);
    expect(message.limit).toBe(LINKEDIN_NOTE_LIMIT);
    expect(message.subject).toBeNull();
  });

  it("stays within the note limit even for long names and titles", () => {
    const message = buildOutreachMessage({
      ...base,
      companyName: "Norddeutsche Maschinenbau und Anlagentechnik Gesellschaft mbH & Co. KG",
      contactName: "Dr. Maximiliane von Hohenberg-Lichtenstein",
      vacancyTitle:
        "Senior Servicetechniker für Instandhaltung und Inbetriebnahme im Außendienst (m/w/d)",
    });
    expect(message.body.length).toBeLessThanOrEqual(LINKEDIN_NOTE_LIMIT);
    expect(message.body).toContain("Kontakt");
  });

  it("does not pitch the video in the connection note", () => {
    expect(buildOutreachMessage(base).body).not.toMatch(/video/i);
  });
});

describe("buildOutreachMessage — no legal boilerplate", () => {
  // The drafts are what one person writes to another. Compliance wording
  // is not the CRM's job and reads as filler in a first message.
  it.each(["LINKEDIN", "EMAIL"] as const)("keeps %s free of it", (channel) => {
    const { subject, body } = buildOutreachMessage({ ...base, channel });
    for (const text of [subject ?? "", body]) {
      expect(text).not.toMatch(/DSGVO|UWG|§|Einwilligung|Datenschutz/);
    }
  });
});

describe("buildOutreachMessage — E-Mail", () => {
  const email: OutreachMessageInput = { ...base, channel: "EMAIL" };

  it("returns a subject line carrying the cleaned vacancy title", () => {
    const { subject } = buildOutreachMessage(email);
    expect(subject).toContain("Bilanzbuchhalter");
    expect(subject).not.toContain("(m/w/d)");
  });

  it("returns a subject line without a vacancy", () => {
    const message = buildOutreachMessage({ ...email, vacancyTitle: null });
    expect(message.subject).toContain("Muster GmbH");
  });

  it("has no length limit", () => {
    expect(buildOutreachMessage(email).limit).toBeNull();
  });
});
