import { describe, expect, it } from "vitest";
import {
  SESSION_MAX_AGE_SECONDS,
  checkPassword,
  createSessionToken,
  verifySessionToken,
} from "../../src/lib/auth";

const SECRET = "test-secret-at-least-32-characters-long";
const NOW = new Date("2026-08-20T12:00:00Z");

function later(seconds: number): Date {
  return new Date(NOW.getTime() + seconds * 1000);
}

describe("checkPassword", () => {
  it("accepts the configured password", () => {
    expect(checkPassword("hunter2", "hunter2")).toBe(true);
  });

  it("rejects a wrong password, including a prefix of the right one", () => {
    expect(checkPassword("hunter", "hunter2")).toBe(false);
    expect(checkPassword("hunter22", "hunter2")).toBe(false);
    expect(checkPassword("", "hunter2")).toBe(false);
  });

  it("rejects everything when no password is configured", () => {
    expect(checkPassword("hunter2", "")).toBe(false);
    expect(checkPassword("", "")).toBe(false);
  });
});

describe("session token", () => {
  it("round-trips a freshly issued token", async () => {
    const token = await createSessionToken(SECRET, NOW);

    expect(await verifySessionToken(token, SECRET, NOW)).toBe(true);
  });

  it("stays valid until it expires", async () => {
    const token = await createSessionToken(SECRET, NOW);

    expect(await verifySessionToken(token, SECRET, later(SESSION_MAX_AGE_SECONDS - 60))).toBe(true);
    expect(await verifySessionToken(token, SECRET, later(SESSION_MAX_AGE_SECONDS + 60))).toBe(false);
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await createSessionToken(SECRET, NOW);

    expect(await verifySessionToken(token, "another-secret-entirely", NOW)).toBe(false);
  });

  it("rejects a tampered expiry", async () => {
    const token = await createSessionToken(SECRET, NOW);
    const [, signature] = token.split(".");
    const forged = `${99999999999}.${signature}`;

    expect(await verifySessionToken(forged, SECRET, NOW)).toBe(false);
  });

  it("rejects missing or malformed tokens", async () => {
    expect(await verifySessionToken(undefined, SECRET, NOW)).toBe(false);
    expect(await verifySessionToken("", SECRET, NOW)).toBe(false);
    expect(await verifySessionToken("garbage", SECRET, NOW)).toBe(false);
    expect(await verifySessionToken("1.2.3", SECRET, NOW)).toBe(false);
  });

  it("rejects every token when no secret is configured", async () => {
    const token = await createSessionToken(SECRET, NOW);

    expect(await verifySessionToken(token, "", NOW)).toBe(false);
  });
});
