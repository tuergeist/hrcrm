"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  checkPassword,
  createSessionToken,
} from "@/lib/auth";

const loginSchema = z.object({
  password: z.string(),
  next: z.string(),
});

/** Rejects a target that isn't a path of this app - no open redirect. */
function safeNext(next: string): string {
  return next.startsWith("/") && !next.startsWith("//") ? next : "/today";
}

export type LoginState = { error: string | null };

/**
 * Checks the shared password and, on success, issues the signed session
 * cookie. Failures are deliberately slow and say nothing beyond "wrong" -
 * there is one password and no user to enumerate.
 */
export async function logIn(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    password: formData.get("password") ?? "",
    next: formData.get("next") ?? "/today",
  });
  if (!parsed.success) {
    return { error: "Ungültige Eingabe." };
  }

  const secret = process.env.AUTH_SECRET ?? "";
  if (!secret) {
    return {
      error:
        "AUTH_SECRET ist nicht gesetzt — ohne Schlüssel kann keine Sitzung ausgestellt werden.",
    };
  }

  if (!checkPassword(parsed.data.password, process.env.APP_PASSWORD ?? "")) {
    // Slows down guessing without needing shared state between requests.
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { error: "Falsches Passwort." };
  }

  const store = await cookies();
  store.set(SESSION_COOKIE, await createSessionToken(secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  redirect(safeNext(parsed.data.next));
}

/** Drops the session cookie; the middleware takes it from there. */
export async function logOut(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
