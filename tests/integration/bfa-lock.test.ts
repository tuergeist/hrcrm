import { Client } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import {
  acquireRunLock,
  isRunActive,
  releaseRunLock,
} from "../../src/server/bfa/import";

// Postgres advisory locks are session (connection) scoped, so contention
// must be tested from a genuinely separate connection, not a second call on
// the same pool. RUN_LOCK_KEY must match the fixed key in
// src/server/bfa/import.ts.
const RUN_LOCK_KEY = 918273645;

describe("bfa run lock", () => {
  let secondConnection: Client | undefined;

  afterEach(async () => {
    await releaseRunLock();
    if (secondConnection) {
      await secondConnection.query("SELECT pg_advisory_unlock($1)", [
        RUN_LOCK_KEY,
      ]);
      await secondConnection.end();
      secondConnection = undefined;
    }
  });

  it("acquireRunLock returns true when the lock is free", async () => {
    await expect(acquireRunLock()).resolves.toBe(true);
  });

  it("acquireRunLock returns false when a concurrent connection already holds it", async () => {
    secondConnection = new Client({ connectionString: process.env.DATABASE_URL });
    await secondConnection.connect();
    await secondConnection.query("SELECT pg_try_advisory_lock($1)", [
      RUN_LOCK_KEY,
    ]);

    await expect(acquireRunLock()).resolves.toBe(false);
  });

  it("releaseRunLock succeeds even when called without a prior successful acquire", async () => {
    await expect(releaseRunLock()).resolves.toBeUndefined();
  });

  it("isRunActive returns false when the lock is free", async () => {
    await expect(isRunActive()).resolves.toBe(false);
  });

  it("isRunActive returns true when a concurrent connection already holds the lock", async () => {
    secondConnection = new Client({ connectionString: process.env.DATABASE_URL });
    await secondConnection.connect();
    await secondConnection.query("SELECT pg_try_advisory_lock($1)", [
      RUN_LOCK_KEY,
    ]);

    await expect(isRunActive()).resolves.toBe(true);
  });

  it("isRunActive leaves no lock held when it returns false (probe releases what it acquired)", async () => {
    await expect(isRunActive()).resolves.toBe(false);

    secondConnection = new Client({ connectionString: process.env.DATABASE_URL });
    await secondConnection.connect();
    const result = await secondConnection.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [RUN_LOCK_KEY],
    );
    expect(result.rows[0]?.locked).toBe(true);
  });
});
