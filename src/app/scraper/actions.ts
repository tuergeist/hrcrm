"use server";

import { spawn } from "node:child_process";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isRunActive } from "@/server/bfa/import";
import { finishScraperRun, reconcileStaleRun, startScraperRun } from "@/server/db/scraper-run";

const startScraperRunSchema = z.object({
  searchRegion: z.string().trim().min(1, "Region darf nicht leer sein."),
});

/**
 * Triggers the existing BfA scraper worker as a detached, un-awaited child
 * process (specs/005 research.md §1) - never executes scraping logic inline
 * in the request/response cycle. The advisory lock itself is still acquired
 * and released by that child process, unchanged - NOT held by this action
 * across the run's lifetime, so a Next.js server restart mid-run can't
 * silently drop the lock out from under a scrape that's still going (an
 * earlier version of this action tried holding the lock here instead; a
 * dedicated advisory-lock session lives and dies with its own connection,
 * which does not survive a server restart the way the detached child
 * process does).
 *
 * What this action DOES do synchronously, before returning, is create the
 * ScraperRun row itself (rather than leaving that to the child) - so the
 * UI reflects "läuft" immediately after the click instead of only after a
 * manual reload once the child has booted far enough to write its own row.
 * isRunActive() (the real lock probe) is still checked first as a
 * best-effort quick rejection for the common case; it can't fully close
 * the race during a fresh child's boot window (a second click landing in
 * that narrow window can still create a second RUNNING row and spawn a
 * second child) - but that's bounded and harmless: the two children still
 * race for the one real advisory lock, so at most one of them ever writes
 * scraped data (FR-008 holds regardless), the other finishes immediately
 * with a "another run is already in progress" FAILED row.
 *
 * The region is per-run, not fixed to the container's BFA_SEARCH_REGION
 * env var: it's read from the form, validated, then passed to the spawned
 * child via an env override on that one spawn() call only - the running
 * Next.js process's own process.env (and any other run's) is untouched.
 */
export async function startScraperRunAction(formData: FormData): Promise<{
  started: boolean;
  message: string;
}> {
  const parsed = startScraperRunSchema.safeParse({
    searchRegion: formData.get("searchRegion"),
  });
  if (!parsed.success) {
    return {
      started: false,
      message: parsed.error.issues[0]?.message ?? "Ungültige Eingabe.",
    };
  }
  const { searchRegion } = parsed.data;

  await reconcileStaleRun();

  if (await isRunActive()) {
    return { started: false, message: "Es läuft bereits ein Scraper-Lauf." };
  }

  const run = await startScraperRun({ triggeredBy: "web-ui", searchRegion });

  const child = spawn("npm", ["run", "scraper:bfa"], {
    cwd: process.cwd(),
    env: { ...process.env, SCRAPER_RUN_ID: run.id, BFA_SEARCH_REGION: searchRegion },
    detached: true,
    stdio: "ignore",
  });

  child.on("error", (err) => {
    finishScraperRun(run.id, {
      status: "FAILED",
      errorMessage: `Scraper-Prozess konnte nicht gestartet werden: ${err.message}`,
      vacanciesFoundCount: 0,
      companiesCreatedCount: 0,
      autoExcludedCount: 0,
      duplicatesSkippedCount: 0,
    }).catch(() => {});
  });
  child.unref();

  revalidatePath("/scraper");

  return { started: true, message: "Scraper-Lauf gestartet." };
}
