import type { PipelineStage } from "@/generated/prisma/enums";

/**
 * The one next-step to prompt on the company detail page (research.md §3,
 * FR-004/FR-005). `DONE` is defensive/unreachable via normal use -
 * `closeSequence` sets `isActive=false`, so `activeSequence` becomes `null`
 * (→ `REOPEN`) before `hasClosure` could ever be observed `true` here.
 */
export type NextActionId =
  | "QUALIFY"
  | "SET_CONTACT"
  | "SEND_CONNECTION_REQUEST"
  | "ACCEPT_CONNECTION_REQUEST"
  | "SEND_VIDEO"
  | "RECORD_VIDEO_VIEW"
  | "AWAIT_RESPONSE"
  | "RECORD_CLOSURE"
  | "REOPEN"
  | "EXCLUDED"
  | "DONE";

/**
 * A deliberately narrow projection of `CompanyDetail` (booleans/enums only)
 * so `getNextAction` has no dependency on `@/generated/prisma` beyond the
 * `PipelineStage` enum - fully unit-testable, no DB, no mocking.
 */
export type NextActionInput = {
  activeSequence: {
    currentStage: PipelineStage;
    hasConnectionRequest: boolean;
    connectionRequestAccepted: boolean;
    hasVideoEvent: boolean;
    videoViewed: boolean;
    hasClosure: boolean;
  } | null;
  qualified: boolean | null;
  hasActiveContact: boolean;
};

/**
 * Maps a company's current state to the one next step to highlight
 * (research.md §3's mapping table). Pure - no DB access.
 */
export function getNextAction(input: NextActionInput): NextActionId {
  const { activeSequence, qualified, hasActiveContact } = input;

  if (!activeSequence) {
    return "REOPEN";
  }

  if (activeSequence.hasClosure) {
    return "DONE";
  }

  switch (activeSequence.currentStage) {
    case "RECHERCHIERT":
      if (qualified === null) return "QUALIFY";
      if (qualified === false) return "EXCLUDED";
      return hasActiveContact ? "SEND_CONNECTION_REQUEST" : "SET_CONTACT";
    case "ANGEFRAGT":
      return "ACCEPT_CONNECTION_REQUEST";
    case "VERNETZT":
      return "SEND_VIDEO";
    case "VIDEO_RAUS":
      return activeSequence.videoViewed
        ? "AWAIT_RESPONSE"
        : "RECORD_VIDEO_VIEW";
    case "IM_GESPRAECH":
    case "ANGEBOT":
      return "RECORD_CLOSURE";
  }
}

/**
 * The operator-facing instruction for each `NextActionId`: what to do and
 * how to do it. Kept next to `getNextAction` so a new action id can't be
 * added without a matching instruction (exhaustive `Record`).
 */
export type NextActionGuide = {
  /** Imperative short label, e.g. "Vernetzungsanfrage senden". */
  label: string;
  /** One sentence: what this step accomplishes. */
  what: string;
  /** The concrete steps, in the order they're carried out. */
  how: string[];
  /** Where in the workflow week this belongs (readme.md), if fixed. */
  when?: string;
};

export const NEXT_ACTION_GUIDE: Record<NextActionId, NextActionGuide> = {
  QUALIFY: {
    label: "Firma qualifizieren",
    what: "Entscheiden, ob die Firma in die Ansprache geht.",
    when: "Montag, nach der Recherche",
    how: [
      "Website und Anzeige prüfen: 20–200 Mitarbeiter, Anzeige älter als 45 Tage.",
      "Raus, wenn: eigenes Recruiting-Team, Konzern, bereits ein Personalvermittler beauftragt.",
      "Passt sie: „Qualifiziert“. Sonst „Ausgeschlossen“ mit Grund — die Firma verschwindet dann aus Pipeline und „Heute“.",
    ],
  },
  SET_CONTACT: {
    label: "Ansprechpartner eintragen",
    what: "Die eine Person finden, die angeschrieben wird.",
    when: "Montag/Dienstag",
    how: [
      "Unter 100 Mitarbeitern: Geschäftsführung. Ab 100: HR-Leitung.",
      "Auf LinkedIn suchen, Name, Position und Profil-URL übernehmen.",
      "E-Mail und Telefon nur eintragen, wenn sie ohne Aufwand auffindbar sind.",
    ],
  },
  SEND_CONNECTION_REQUEST: {
    label: "Vernetzungsanfrage senden",
    what: "Erstkontakt herstellen — mit Notiz, ohne Pitch.",
    when: "Dienstag/Mittwoch",
    how: [
      "Kanal wählen. Erstkontakt läuft über LinkedIn.",
      "„Vorschlag erstellen“, Text prüfen und anpassen — kein Pitch, der einzige Zweck ist die Annahme.",
      "Text kopieren, in LinkedIn als Notiz zur Anfrage einfügen und abschicken.",
      "Hier das Datum erfassen und speichern — die Firma wechselt auf „Angefragt“.",
    ],
  },
  ACCEPT_CONNECTION_REQUEST: {
    label: "Annahme erfassen",
    what: "Warten, bis die Anfrage angenommen wird, und das Datum festhalten.",
    when: "laufend, bis Donnerstag",
    how: [
      "LinkedIn-Benachrichtigungen prüfen; nicht nachfassen, nicht auf einen zweiten Kanal wechseln.",
      "Nach Annahme das Datum eintragen — die Firma landet auf der Aufnahmeliste für den Freitagsblock.",
    ],
  },
  SEND_VIDEO: {
    label: "Loom-Video senden",
    what: "90-Sekunden-Video mit genau einem Aufhänger aus der Anzeige.",
    when: "Freitagvormittag, frühestens einen Tag nach der Annahme",
    how: [
      "Jetzt erst die Anzeige analysieren und einen einzigen Aufhänger festlegen.",
      "Loom aufnehmen, maximal 90 Sekunden, konkret am Anzeigentext.",
      "„Vorschlag erstellen“ schreibt die Begleitnachricht — sie verkauft nur den Klick, nicht die Leistung.",
      "Über denselben Kanal senden wie die Anfrage. Danach Aufhänger, Link und Datum hier erfassen.",
    ],
  },
  RECORD_VIDEO_VIEW: {
    label: "Videoaufruf erfassen",
    what: "Festhalten, ob und wie lange das Video gesehen wurde.",
    how: [
      "Loom-Statistik prüfen und die Wiedergabedauer eintragen.",
      "Follow-up 1 wird Tag 4 nach Versand fällig und erscheint dann unter „Heute“.",
    ],
  },
  AWAIT_RESPONSE: {
    label: "Follow-ups und Antwort",
    what: "Nachfassen, bis eine Antwort kommt oder die Sequenz endet.",
    how: [
      "Tag 4: neuer Inhalt, keine Erinnerung. Tag 10: Abschluss mit Leitfaden — der wird am häufigsten beantwortet. Beide stehen unter „Heute“ bereit, wenn sie fällig sind.",
      "Nach dem vierten Kontakt ist Schluss, Wiedervorlage in drei Monaten.",
      "Kommt eine Antwort — auch „gerade kein Bedarf“ — hier erfassen: die Sequenz endet damit sofort.",
    ],
  },
  RECORD_CLOSURE: {
    label: "Abschluss erfassen",
    what: "Das Ergebnis festhalten und die Sequenz schließen.",
    how: [
      "Termin, Absage oder keine Reaktion wählen.",
      "Bei „Termin vereinbart“ das Termindatum eintragen.",
      "Kein Interesse: Wiedervorlage in drei Monaten, dann „Erneut aufnehmen“.",
    ],
  },
  REOPEN: {
    label: "Erneut aufnehmen",
    what: "Die Firma hat keine laufende Sequenz.",
    how: [
      "„Erneut aufnehmen“ startet eine neue Sequenz bei „Recherchiert“ — die alte bleibt im Verlauf stehen.",
    ],
  },
  EXCLUDED: {
    label: "Ausgeschlossen",
    what: "Für diese Firma ist nichts zu tun.",
    how: [
      "War der Ausschluss falsch: Qualifikation auf „Offen“ zurücksetzen.",
    ],
  },
  DONE: {
    label: "Abgeschlossen",
    what: "Die Sequenz ist abgeschlossen.",
    how: ["Für eine neue Ansprache eine neue Sequenz aufnehmen."],
  },
};
