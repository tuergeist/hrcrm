import { describe, expect, it } from "vitest";
import { checkAge } from "../../src/server/bfa/qualify";

describe("checkAge", () => {
  const today = new Date("2026-08-15T00:00:00Z");

  it("returns OLDER_THAN_45_DAYS when today - ersteVeroeffentlichungsdatum > 45", () => {
    // 2026-08-15 minus 46 days
    expect(checkAge("2026-06-30", today)).toBe("OLDER_THAN_45_DAYS");
  });

  it("returns NOT_OLDER_THAN_45_DAYS when the gap is <= 45 (a definitively young posting)", () => {
    // 2026-08-15 minus 10 days - definitively young, must not be "undetermined"
    expect(checkAge("2026-08-05", today)).toBe("NOT_OLDER_THAN_45_DAYS");
  });

  it("returns NOT_OLDER_THAN_45_DAYS at exactly the 45-day boundary", () => {
    expect(checkAge("2026-07-01", today)).toBe("NOT_OLDER_THAN_45_DAYS");
  });

  it("returns UNDETERMINED when the date is missing", () => {
    expect(checkAge(null, today)).toBe("UNDETERMINED");
    expect(checkAge(undefined, today)).toBe("UNDETERMINED");
  });

  it("returns UNDETERMINED when the date is unparseable", () => {
    expect(checkAge("not-a-date", today)).toBe("UNDETERMINED");
  });
});
