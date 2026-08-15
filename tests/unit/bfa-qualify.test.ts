import { describe, expect, it } from "vitest";
import { checkAge, groupPostingsByEmployer } from "../../src/server/bfa/qualify";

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

describe("groupPostingsByEmployer", () => {
  function posting(overrides: {
    kundennummerHash?: string | null;
    arbeitgeber: string;
  }) {
    return { kundennummerHash: null, ...overrides };
  }

  it("groups by kundennummerHash when present", () => {
    const postings = [
      posting({ kundennummerHash: "kh-1", arbeitgeber: "Firma A" }),
      posting({ kundennummerHash: "kh-1", arbeitgeber: "Firma A GmbH" }),
    ];

    const groups = groupPostingsByEmployer(postings);

    expect(groups).toHaveLength(1);
    expect(groups[0].postings).toHaveLength(2);
  });

  it("falls back to normalized (trim + collapse whitespace + casefold) arbeitgeber name when kundennummerHash is absent", () => {
    const postings = [
      posting({ arbeitgeber: "  Beta   GmbH " }),
      posting({ arbeitgeber: "beta gmbh" }),
      posting({ arbeitgeber: "Gamma AG" }),
    ];

    const groups = groupPostingsByEmployer(postings);

    expect(groups).toHaveLength(2);
    const betaGroup = groups.find((g) => g.postings.length === 2);
    expect(betaGroup).toBeDefined();
  });

  it("flags groups of size >= 5 as auto-excluded", () => {
    const postings = Array.from({ length: 5 }, (_, i) =>
      posting({ kundennummerHash: "kh-big", arbeitgeber: `Firma ${i}` }),
    );

    const groups = groupPostingsByEmployer(postings);

    expect(groups).toHaveLength(1);
    expect(groups[0].autoExcluded).toBe(true);
  });

  it("does not flag groups of size <= 4", () => {
    const postings = Array.from({ length: 4 }, (_, i) =>
      posting({ kundennummerHash: "kh-small", arbeitgeber: `Firma ${i}` }),
    );

    const groups = groupPostingsByEmployer(postings);

    expect(groups).toHaveLength(1);
    expect(groups[0].autoExcluded).toBe(false);
  });
});
