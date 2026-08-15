import { PageHeader } from "@/components/page-header";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDashboardMetrics } from "@/server/db/dashboard";

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function currentWeekRange(): { from: string; to: string } {
  const now = new Date();
  const day = now.getDay() === 0 ? 7 : now.getDay(); // Monday=1..Sunday=7
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { from: isoDate(monday), to: isoDate(sunday) };
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(0)}%`;
}

const TILES: { key: keyof Awaited<ReturnType<typeof getDashboardMetrics>>; label: string; percent?: boolean }[] = [
  { key: "kontakte", label: "Kontakte" },
  { key: "annahmen", label: "Annahmen" },
  { key: "views", label: "Views" },
  { key: "antworten", label: "Antworten" },
  { key: "termine", label: "Termine" },
  { key: "annahmequote", label: "Annahmequote", percent: true },
  { key: "viewRate", label: "View Rate", percent: true },
  { key: "antwortquoteVideo", label: "Antwortquote Video", percent: true },
  { key: "terminquote", label: "Terminquote", percent: true },
];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { from: fromParam, to: toParam } = await searchParams;
  const defaultRange = currentWeekRange();
  const from = fromParam ?? defaultRange.from;
  const to = toParam ?? defaultRange.to;

  const metrics = await getDashboardMetrics(new Date(from), new Date(to));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="KPI-Dashboard" />

      <form method="get" className="flex items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="from">Von</Label>
          <Input id="from" name="from" type="date" defaultValue={from} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="to">Bis</Label>
          <Input id="to" name="to" type="date" defaultValue={to} />
        </div>
        <Button type="submit" size="sm" variant="outline">
          Anzeigen
        </Button>
      </form>

      {metrics.lowSampleSize && (
        <Alert>
          <AlertTitle>
            Weniger als 60 Kontakte im Zeitraum — Quoten erst ab 60–80
            Kontakten belastbar interpretieren.
          </AlertTitle>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {TILES.map((tile) => (
          <Card key={tile.key} size="sm">
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">
                {tile.label}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {tile.percent
                ? formatPercent(metrics[tile.key] as number)
                : metrics[tile.key]}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Trichter</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <span>Kontakte ({metrics.kontakte})</span>
          <span>→</span>
          <span>Annahmen ({metrics.annahmen})</span>
          <span>→</span>
          <span>Views ({metrics.views})</span>
          <span>→</span>
          <span>Antworten ({metrics.antworten})</span>
          <span>→</span>
          <span>Termine ({metrics.termine})</span>
        </CardContent>
      </Card>
    </div>
  );
}
