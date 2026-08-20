import { PageHeader } from "@/components/page-header";
import { ScraperRunStatusCard } from "@/components/scraper-run-status";
import { ScraperStartButton } from "@/components/scraper-start-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
// Base UI's <Select.Value> renders the raw value unless the root is given
// the value->label mapping, which is why this list is passed twice.
const WORKING_TIME_OPTIONS = [
  { value: "ANY", label: "alle" },
  { value: "VOLLZEIT", label: "Vollzeit" },
  { value: "TEILZEIT", label: "Teilzeit" },
];

async function handleStartScraperRun(formData: FormData) {
  "use server";
  await startScraperRunAction(formData);
}

/** Reads one recorded search parameter off the last run's `searchParams`. */
function lastParam(searchParams: unknown, key: string): unknown {
  if (searchParams && typeof searchParams === "object" && key in searchParams) {
    return (searchParams as Record<string, unknown>)[key];
  }
  return undefined;
}

function lastString(searchParams: unknown, key: string): string | null {
  const value = lastParam(searchParams, key);
  return typeof value === "string" ? value : null;
}

function lastNumber(searchParams: unknown, key: string): number | null {
  const value = lastParam(searchParams, key);
  return typeof value === "number" ? value : null;
}

function lastBool(searchParams: unknown, key: string, fallback: boolean): boolean {
  const value = lastParam(searchParams, key);
  return typeof value === "boolean" ? value : fallback;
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

  // Every field defaults to what the last run used, so a repeat run is one
  // click. First use falls back to the container's env vars (still the
  // default for any CLI-triggered run) and the workflow's own defaults.
  const params = latest?.searchParams;
  const defaults = {
    region:
      lastString(params, "searchRegion") ??
      lastString(params, "wo") ??
      process.env.BFA_SEARCH_REGION ??
      "",
    radiusKm: lastNumber(params, "searchRadiusKm"),
    excludeStaffing: lastBool(params, "excludeStaffingAgencies", true),
    onlyRegularJobs: lastBool(params, "onlyRegularJobs", true),
    workingTime: lastString(params, "workingTime") ?? "ANY",
    minAgeDays: lastNumber(params, "minAgeDays") ?? 45,
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Scraper" />

      <Card>
        <CardHeader>
          <CardTitle>Suche</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            action={handleStartScraperRun}
            className="flex flex-col gap-4 text-sm"
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="searchRegion">Region</Label>
                <Input
                  id="searchRegion"
                  name="searchRegion"
                  defaultValue={defaults.region}
                  placeholder="z. B. Hamburg"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="searchRadiusKm">Umkreis (km)</Label>
                <Input
                  id="searchRadiusKm"
                  name="searchRadiusKm"
                  type="number"
                  min={1}
                  className="w-32"
                  defaultValue={defaults.radiusKm ?? ""}
                  placeholder="ohne"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="minAgeDays">Anzeige älter als (Tage)</Label>
                <Input
                  id="minAgeDays"
                  name="minAgeDays"
                  type="number"
                  min={1}
                  max={100}
                  className="w-40"
                  defaultValue={defaults.minAgeDays}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="workingTime">Arbeitszeit</Label>
                <Select
                  name="workingTime"
                  defaultValue={defaults.workingTime}
                  items={WORKING_TIME_OPTIONS}
                >
                  <SelectTrigger id="workingTime" className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WORKING_TIME_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label className="flex items-center gap-2 font-normal">
                <Checkbox
                  name="excludeStaffingAgencies"
                  defaultChecked={defaults.excludeStaffing}
                />
                Zeitarbeit und Personalvermittler ausschließen
              </Label>
              <Label className="flex items-center gap-2 font-normal">
                <Checkbox
                  name="onlyRegularJobs"
                  defaultChecked={defaults.onlyRegularJobs}
                />
                Nur Arbeitsstellen — keine Ausbildung, Praktikum, duales Studium
              </Label>
            </div>

            <p className="text-muted-foreground">
              Das Alter der Anzeige prüft der Scraper selbst, nachdem er die
              Details geladen hat — die Jobbörse kann nur „veröffentlicht
              innerhalb der letzten 100 Tage“ filtern, nicht die Gegenrichtung.
            </p>

            <ScraperStartButton alreadyActive={active} />
          </form>
        </CardContent>
      </Card>

      <ScraperRunStatusCard run={latest} active={active} />
    </div>
  );
}
