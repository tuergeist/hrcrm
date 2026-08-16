import { PageHeader } from "@/components/page-header";
import { ScraperRunStatusCard } from "@/components/scraper-run-status";
import { Button } from "@/components/ui/button";
import { isRunActive } from "@/server/bfa/import";
import {
  getLatestScraperRun,
  reconcileStaleRun,
} from "@/server/db/scraper-run";
import { startScraperRunAction } from "./actions";

// The <form action> prop only accepts a callback returning void|Promise<void>
// (React's form-action typing) - startScraperRunAction's documented return
// (contracts/scraper-service-layer.md) carries a { started, message } result
// for callers that want it, so this discards it for the button's own
// use. The actually-visible feedback is the revalidated page: after a
// declined attempt the status card still shows "läuft" (a run really is
// active - that's why it declined), so nothing further needs to render here.
async function handleStartScraperRun() {
  "use server";
  await startScraperRunAction();
}

export default async function ScraperPage() {
  // Self-heals what this view displays on every open (specs/005 US2).
  await reconcileStaleRun();

  const latest = await getLatestScraperRun();
  const active = latest?.status === "RUNNING" ? await isRunActive() : false;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Scraper"
        actions={
          <form action={handleStartScraperRun}>
            <Button type="submit" disabled={active}>
              Scraper starten
            </Button>
          </form>
        }
      />

      <ScraperRunStatusCard run={latest} active={active} />
    </div>
  );
}
