"use server";

import { spawn } from "node:child_process";
import { revalidatePath } from "next/cache";
import { isRunActive } from "@/server/bfa/import";
import { reconcileStaleRun } from "@/server/db/scraper-run";

/**
 * Triggers the existing BfA scraper worker as a detached, un-awaited child
 * process (specs/005 research.md §1) - never executes scraping logic inline
 * in the request/response cycle. Reconciles any stale RUNNING row first,
 * then gates on the advisory lock (not ScraperRun.status alone, FR-002/
 * FR-004) so a repeated click never starts a second concurrent run.
 */
export async function startScraperRunAction(): Promise<{
  started: boolean;
  message: string;
}> {
  await reconcileStaleRun();

  if (await isRunActive()) {
    return { started: false, message: "Es läuft bereits ein Scraper-Lauf." };
  }

  spawn("npm", ["run", "scraper:bfa"], {
    cwd: process.cwd(),
    env: process.env,
    detached: true,
    stdio: "ignore",
  }).unref();

  revalidatePath("/scraper");

  return { started: true, message: "Scraper-Lauf gestartet." };
}
