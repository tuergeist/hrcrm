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
