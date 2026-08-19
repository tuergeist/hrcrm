import { PageHeader } from "@/components/page-header";
import { ScraperRunStatusCard } from "@/components/scraper-run-status";
import { ScraperStartButton } from "@/components/scraper-start-button";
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
  // status=RUNNING is now written synchronously by startScraperRunAction
  // before it returns, and reconcileStaleRun() above already corrected any
  // row left over from a crashed process - so the row's own status is an
  // accurate, immediate signal, no separate lock probe needed here.
  const active = latest?.status === "RUNNING";

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Scraper"
        actions={
          <form action={handleStartScraperRun}>
            <ScraperStartButton alreadyActive={active} />
          </form>
        }
      />

      <ScraperRunStatusCard run={latest} active={active} />
    </div>
  );
}
