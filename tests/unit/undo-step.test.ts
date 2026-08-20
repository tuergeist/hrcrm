import { describe, expect, it } from "vitest";
import { determineUndoableStep, type UndoState } from "../../src/lib/undo-step";

const fresh: UndoState = {
  isActive: true,
  hasClosure: false,
  hasResponse: false,
  followUpCount: 0,
  video: null,
  connectionRequest: null,
};

describe("determineUndoableStep", () => {
  it("has nothing to undo on a fresh sequence", () => {
    expect(determineUndoableStep(fresh)).toBeNull();
  });

  it("undoes a sent connection request", () => {
    expect(
      determineUndoableStep({
        ...fresh,
        connectionRequest: { accepted: false },
      }),
    ).toBe("CONNECTION_REQUEST_SENT");
  });

  it("undoes the acceptance before the request itself", () => {
    expect(
      determineUndoableStep({
        ...fresh,
        connectionRequest: { accepted: true },
      }),
    ).toBe("CONNECTION_REQUEST_ACCEPTED");
  });

  it("undoes the video before the acceptance", () => {
    expect(
      determineUndoableStep({
        ...fresh,
        connectionRequest: { accepted: true },
        video: { viewed: false },
      }),
    ).toBe("VIDEO_SENT");
  });

  it("undoes a recorded view before the video itself", () => {
    expect(
      determineUndoableStep({
        ...fresh,
        connectionRequest: { accepted: true },
        video: { viewed: true },
      }),
    ).toBe("VIDEO_VIEWED");
  });

  it("undoes the latest follow-up before the video", () => {
    expect(
      determineUndoableStep({
        ...fresh,
        connectionRequest: { accepted: true },
        video: { viewed: true },
        followUpCount: 1,
      }),
    ).toBe("FOLLOW_UP");
  });

  it("undoes a recorded response before everything else", () => {
    expect(
      determineUndoableStep({
        ...fresh,
        connectionRequest: { accepted: true },
        video: { viewed: true },
        followUpCount: 2,
        hasResponse: true,
      }),
    ).toBe("RESPONSE");
  });

  it("has nothing to undo once the sequence is closed", () => {
    expect(
      determineUndoableStep({
        ...fresh,
        connectionRequest: { accepted: true },
        hasClosure: true,
        isActive: false,
      }),
    ).toBeNull();
  });
});
