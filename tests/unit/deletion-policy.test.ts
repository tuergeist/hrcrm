import { describe, expect, it } from "vitest";
import {
  computeDeletionDate,
  DELETION_RETENTION_MONTHS,
} from "../../src/server/db/deletion-policy";

describe("computeDeletionDate", () => {
  it("returns closedAt + DELETION_RETENTION_MONTHS months", () => {
    const closedAt = new Date("2026-01-15T00:00:00.000Z");
    const expected = new Date(closedAt);
    expected.setUTCMonth(expected.getUTCMonth() + DELETION_RETENTION_MONTHS);

    expect(computeDeletionDate(closedAt).toISOString()).toBe(
      expected.toISOString(),
    );
  });
});
