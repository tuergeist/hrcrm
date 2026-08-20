/**
 * Which recorded step can be taken back. Every step of the sequence is one
 * click away from being recorded, so every step has to be one click away
 * from being un-recorded - otherwise a misclick is permanent and the KPIs
 * (Annahmequote, View Rate) count an event that never happened.
 *
 * Only the most recent step is undoable. That keeps the rule simple to
 * state and makes each undo a plain inverse: remove the row that was
 * written, step the pipeline back to where it was.
 */
export type UndoableStep =
  | "CONNECTION_REQUEST_SENT"
  | "CONNECTION_REQUEST_ACCEPTED"
  | "VIDEO_SENT"
  | "VIDEO_VIEWED"
  | "FOLLOW_UP"
  | "RESPONSE";

/**
 * A narrow projection of the sequence - booleans and counts only - so the
 * rule is unit-testable without a database and can be evaluated both in the
 * UI (from `CompanyDetail`) and in the service layer (from a query).
 */
export type UndoState = {
  isActive: boolean;
  hasClosure: boolean;
  hasResponse: boolean;
  followUpCount: number;
  video: { viewed: boolean } | null;
  connectionRequest: { accepted: boolean } | null;
};

/** Newest recorded step first; `null` when there is nothing to take back. */
export function determineUndoableStep(state: UndoState): UndoableStep | null {
  // A closed sequence is corrected by reopening it, not by unwinding steps.
  if (!state.isActive || state.hasClosure) return null;

  if (state.hasResponse) return "RESPONSE";
  if (state.followUpCount > 0) return "FOLLOW_UP";
  if (state.video?.viewed) return "VIDEO_VIEWED";
  if (state.video) return "VIDEO_SENT";
  if (state.connectionRequest?.accepted) return "CONNECTION_REQUEST_ACCEPTED";
  if (state.connectionRequest) return "CONNECTION_REQUEST_SENT";

  return null;
}

/**
 * What was recorded, what the button says, and what the operator is told
 * they are about to delete.
 */
export const UNDO_LABELS: Record<
  UndoableStep,
  { recorded: string; label: string; removes: string }
> = {
  CONNECTION_REQUEST_SENT: {
    recorded: "Vernetzungsanfrage gesendet",
    label: "Anfrage zurücknehmen",
    removes:
      "Die erfasste Vernetzungsanfrage wird gelöscht, die Firma steht wieder auf „Recherchiert“.",
  },
  CONNECTION_REQUEST_ACCEPTED: {
    recorded: "Annahme der Vernetzungsanfrage",
    label: "Annahme zurücknehmen",
    removes:
      "Das Annahmedatum wird gelöscht, die Firma steht wieder auf „Angefragt“. Die Anfrage selbst bleibt.",
  },
  VIDEO_SENT: {
    recorded: "Video gesendet",
    label: "Video zurücknehmen",
    removes:
      "Aufhänger, Loom-Link und Versanddatum werden gelöscht, die Firma steht wieder auf „Vernetzt“.",
  },
  VIDEO_VIEWED: {
    recorded: "Videoaufruf",
    label: "Aufruf zurücknehmen",
    removes:
      "Der erfasste Videoaufruf samt Wiedergabedauer wird gelöscht. Die Stufe ändert sich nicht.",
  },
  FOLLOW_UP: {
    recorded: "Follow-up gesendet",
    label: "Follow-up zurücknehmen",
    removes:
      "Das zuletzt erfasste Follow-up wird gelöscht und ist danach wieder fällig.",
  },
  RESPONSE: {
    recorded: "Antwort erhalten",
    label: "Antwort zurücknehmen",
    removes:
      "Antwortdatum und -kanal werden gelöscht, die Firma geht auf die vorherige Stufe zurück.",
  },
};
