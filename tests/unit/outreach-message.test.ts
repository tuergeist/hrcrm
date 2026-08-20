import { describe, expect, it } from "vitest";
import {
  LINKEDIN_NOTE_LIMIT,
  buildOutreachMessage,
  type OutreachMessageInput,
} from "../../src/lib/outreach-message";

const base: OutreachMessageInput = {
  channel: "LINKEDIN",
  companyName: "Muster GmbH",
  contactName: "Anna Müller",
  vacancyTitle: "Servicetechniker (m/w/d)",
  vacancyOnlineSinceDays: 62,
};

describe("buildOutreachMessage — LinkedIn", () => {
  it("addresses the contact by name", () => {
    expect(buildOutreachMessage(base).body).toContain("Anna Müller");
  });

  it("falls back to a nameless greeting without a contact", () => {
    const message = buildOutreachMessage({ ...base, contactName: null });
    expect(message.body).toMatch(/^Guten Tag,/);
  });

  it("references the vacancy and how long it has been online", () => {
    const { body } = buildOutreachMessage(base);
    expect(body).toContain("Servicetechniker (m/w/d)");
    expect(body).toContain("62 Tagen");
  });

  it("omits the age clause when the online date is unknown", () => {
    const { body } = buildOutreachMessage({
      ...base,
      vacancyOnlineSinceDays: null,
    });
    expect(body).toContain("Servicetechniker (m/w/d)");
    expect(body).not.toContain("Tagen online");
  });

  it("works without a vacancy at all", () => {
    const { body } = buildOutreachMessage({ ...base, vacancyTitle: null });
    expect(body).toContain("Muster GmbH");
    expect(body.length).toBeGreaterThan(0);
  });

  it("reports the LinkedIn note limit and no consent warning", () => {
    const message = buildOutreachMessage(base);
    expect(message.limit).toBe(LINKEDIN_NOTE_LIMIT);
    expect(message.subject).toBeNull();
    expect(message.consentWarning).toBe(false);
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
  });

  it("does not pitch the video in the connection note", () => {
    expect(buildOutreachMessage(base).body).not.toMatch(/video/i);
  });
});

describe("buildOutreachMessage — E-Mail", () => {
  const email: OutreachMessageInput = { ...base, channel: "EMAIL" };

  it("returns a subject line carrying the vacancy title", () => {
    expect(buildOutreachMessage(email).subject).toContain(
      "Servicetechniker (m/w/d)",
    );
  });

  it("returns a subject line without a vacancy", () => {
    const message = buildOutreachMessage({ ...email, vacancyTitle: null });
    expect(message.subject).not.toBeNull();
    expect(message.subject).not.toBe("");
  });

  it("flags the consent requirement and has no length limit", () => {
    const message = buildOutreachMessage(email);
    expect(message.consentWarning).toBe(true);
    expect(message.limit).toBeNull();
  });

  it("carries the Art. 14 DSGVO notice", () => {
    expect(buildOutreachMessage(email).body).toContain("Art. 14 DSGVO");
  });
});
