/**
 * Single shared password for the whole app - there are no user accounts
 * (specs/003 put auth out of scope), and this exists so the CRM can be
 * reachable from the internet at all.
 *
 * Built on Web Crypto rather than node:crypto so the exact same code runs
 * in the Edge middleware that gates every request and in the Server Action
 * that issues the cookie.
 */

export const SESSION_COOKIE = "hrcrm_session";

/** 30 days - long enough that a weekly workflow never hits a login wall. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const encoder = new TextEncoder();

/** Compares two same-length strings without leaking where they differ. */
function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function toBase64Url(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toBase64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

/**
 * Checks the submitted password against the configured one. Both are
 * hashed first so the comparison is over equal-length strings and the
 * password's length doesn't leak through timing. An unset (empty)
 * configured password rejects everything rather than letting everyone in.
 */
export function checkPassword(submitted: string, configured: string): boolean {
  if (!configured) return false;

  // Same-length hex digests; a plain string compare would return early on
  // the first differing character.
  return constantTimeEquals(
    simpleDigest(submitted),
    simpleDigest(configured),
  );
}

/**
 * FNV-1a over the string, widened to 32 hex chars by hashing four salted
 * variants. Not a password hash and not meant to be one - nothing is
 * stored, this only equalizes length for the constant-time comparison
 * above. The password itself lives in an env var either way.
 */
function simpleDigest(value: string): string {
  return [0, 1, 2, 3]
    .map((salt) => {
      let hash = 0x811c9dc5;
      const input = `${salt}:${value}`;
      for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      return hash.toString(16).padStart(8, "0");
    })
    .join("");
}

/** `<expiry epoch seconds>.<HMAC of that expiry>`. */
export async function createSessionToken(
  secret: string,
  now: Date = new Date(),
  maxAgeSeconds: number = SESSION_MAX_AGE_SECONDS,
): Promise<string> {
  const expiresAt = Math.floor(now.getTime() / 1000) + maxAgeSeconds;
  return `${expiresAt}.${await hmac(secret, String(expiresAt))}`;
}

/**
 * True only for a token this server signed and that hasn't expired. An
 * unset secret rejects everything - a missing AUTH_SECRET must lock the
 * app, never open it.
 */
export async function verifySessionToken(
  token: string | undefined,
  secret: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (!token || !secret) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [expiresAt, signature] = parts;
  if (!/^\d+$/.test(expiresAt)) return false;

  const expected = await hmac(secret, expiresAt);
  if (!constantTimeEquals(signature, expected)) return false;

  return Number(expiresAt) * 1000 > now.getTime();
}
