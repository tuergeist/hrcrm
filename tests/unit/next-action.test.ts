import { describe, expect, it } from "vitest";
import { getNextAction, type NextActionInput } from "../../src/lib/next-action";

const base: NextActionInput = {
  activeSequence: {
    currentStage: "RECHERCHIERT",
    hasConnectionRequest: false,
    connectionRequestAccepted: false,
    hasVideoEvent: false,
    videoViewed: false,
    hasClosure: false,
  },
  qualified: null,
  hasActiveContact: false,
};

describe("getNextAction", () => {
  it("returns REOPEN when there is no active sequence", () => {
    expect(getNextAction({ ...base, activeSequence: null })).toBe("REOPEN");
  });

  it("returns QUALIFY for RECHERCHIERT with qualified === null", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: { ...base.activeSequence!, currentStage: "RECHERCHIERT" },
        qualified: null,
      }),
    ).toBe("QUALIFY");
  });

  it("returns EXCLUDED for RECHERCHIERT with qualified === false", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: { ...base.activeSequence!, currentStage: "RECHERCHIERT" },
        qualified: false,
      }),
    ).toBe("EXCLUDED");
  });

  it("returns SET_CONTACT for RECHERCHIERT, qualified === true, no active contact", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: { ...base.activeSequence!, currentStage: "RECHERCHIERT" },
        qualified: true,
        hasActiveContact: false,
      }),
    ).toBe("SET_CONTACT");
  });

  it("returns SEND_CONNECTION_REQUEST for RECHERCHIERT, qualified === true, has active contact", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: { ...base.activeSequence!, currentStage: "RECHERCHIERT" },
        qualified: true,
        hasActiveContact: true,
      }),
    ).toBe("SEND_CONNECTION_REQUEST");
  });

  it("returns ACCEPT_CONNECTION_REQUEST for ANGEFRAGT, not yet accepted", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: {
          ...base.activeSequence!,
          currentStage: "ANGEFRAGT",
          hasConnectionRequest: true,
          connectionRequestAccepted: false,
        },
      }),
    ).toBe("ACCEPT_CONNECTION_REQUEST");
  });

  it("returns SEND_VIDEO for VERNETZT, no video event", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: {
          ...base.activeSequence!,
          currentStage: "VERNETZT",
          hasConnectionRequest: true,
          connectionRequestAccepted: true,
          hasVideoEvent: false,
        },
      }),
    ).toBe("SEND_VIDEO");
  });

  it("returns RECORD_VIDEO_VIEW for VIDEO_RAUS, video present, not viewed", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: {
          ...base.activeSequence!,
          currentStage: "VIDEO_RAUS",
          hasVideoEvent: true,
          videoViewed: false,
        },
      }),
    ).toBe("RECORD_VIDEO_VIEW");
  });

  it("returns AWAIT_RESPONSE for VIDEO_RAUS, viewed, no closure", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: {
          ...base.activeSequence!,
          currentStage: "VIDEO_RAUS",
          hasVideoEvent: true,
          videoViewed: true,
          hasClosure: false,
        },
      }),
    ).toBe("AWAIT_RESPONSE");
  });

  it("returns RECORD_CLOSURE for IM_GESPRAECH, no closure", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: {
          ...base.activeSequence!,
          currentStage: "IM_GESPRAECH",
          hasClosure: false,
        },
      }),
    ).toBe("RECORD_CLOSURE");
  });

  it("returns RECORD_CLOSURE for ANGEBOT, no closure", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: {
          ...base.activeSequence!,
          currentStage: "ANGEBOT",
          hasClosure: false,
        },
      }),
    ).toBe("RECORD_CLOSURE");
  });

  it("returns DONE (defensive) for any stage with hasClosure === true", () => {
    expect(
      getNextAction({
        ...base,
        activeSequence: {
          ...base.activeSequence!,
          currentStage: "ANGEBOT",
          hasClosure: true,
        },
      }),
    ).toBe("DONE");
  });
});
