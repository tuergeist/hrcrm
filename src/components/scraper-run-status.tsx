import type { ScraperRunModel } from "@/generated/prisma/models/ScraperRun";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";

type Props = {
  run: ScraperRunModel | null;
  active: boolean;
};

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

/**
 * Presentational status/result card for /scraper (specs/005 US3): four
 * states - running, success (with counts), failed (with errorMessage), and
 * idle/never-run (EmptyState). `active` is the lock-derived ground truth
 * (FR-002/FR-004), not `run.status` alone.
 */
export function ScraperRunStatusCard({ run, active }: Props) {
  if (!run) {
    return (
      <EmptyState
        title="Noch nie gelaufen"
        description="Starte den ersten Scraper-Lauf über den Button oben."
      />
    );
  }

  const region = extractSearchRegion(run.searchParams);

  if (active) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Badge variant="secondary">läuft</Badge>
            Scraper-Lauf aktiv
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Gestartet am {run.startedAt.toLocaleString("de-DE")}
          {region && <> · Region: {region}</>}
        </CardContent>
      </Card>
    );
  }

  if (run.status === "FAILED") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Badge variant="destructive">fehlgeschlagen</Badge>
            Letzter Lauf
            {region && (
              <span className="font-normal text-muted-foreground">
                · Region: {region}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <p className="text-muted-foreground">{run.errorMessage}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Badge variant="outline">fertig</Badge>
          Letzter Lauf
          {region && (
            <span className="font-normal text-muted-foreground">
              · Region: {region}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Vakanzen gefunden</dt>
            <dd className="text-base font-medium">{run.vacanciesFoundCount}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Firmen angelegt</dt>
            <dd className="text-base font-medium">{run.companiesCreatedCount}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Automatisch ausgeschlossen</dt>
            <dd className="text-base font-medium">{run.autoExcludedCount}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Duplikate übersprungen</dt>
            <dd className="text-base font-medium">{run.duplicatesSkippedCount}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
