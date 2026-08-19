import { PageHeader } from "@/components/page-header";
import { ScraperRunStatusCard } from "@/components/scraper-run-status";
import { ScraperStartButton } from "@/components/scraper-start-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
async function handleStartScraperRun(formData: FormData) {
  "use server";
  await startScraperRunAction(formData);
}

function extractSearchRegion(searchParams: unknown): string | null {
  if (
    searchParams &&
    typeof searchParams === "object" &&
    "searchRegion" in searchParams &&
    typeof (searchParams as { searchRegion: unknown }).searchRegion === "string"
  ) {
    return (searchParams as { searchRegion: string }).searchRegion;
  }
  return null;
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

  // Defaults the region field to whatever was searched last, falling back
  // to the container's BFA_SEARCH_REGION env var (still the default for
  // any CLI-triggered run) so the field is never just empty on first use.
  const defaultRegion =
    extractSearchRegion(latest?.searchParams) ??
    process.env.BFA_SEARCH_REGION ??
    "";

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Scraper"
        actions={
          <form action={handleStartScraperRun} className="flex items-end gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="searchRegion">Region</Label>
              <Input
                id="searchRegion"
                name="searchRegion"
                defaultValue={defaultRegion}
                placeholder="z. B. Hamburg"
                required
              />
            </div>
            <ScraperStartButton alreadyActive={active} />
          </form>
        }
      />

      <ScraperRunStatusCard run={latest} active={active} />
    </div>
  );
}
