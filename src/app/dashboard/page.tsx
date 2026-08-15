import { PageHeader } from "@/components/page-header";
import { FunnelChart, RatioMeters } from "@/components/dashboard-charts";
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

      <Card>
        <CardHeader>
          <CardTitle>Trichter</CardTitle>
        </CardHeader>
        <CardContent>
          <FunnelChart
            kontakte={metrics.kontakte}
            annahmen={metrics.annahmen}
            views={metrics.views}
            antworten={metrics.antworten}
            termine={metrics.termine}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Quoten</CardTitle>
        </CardHeader>
        <CardContent>
          <RatioMeters
            annahmequote={metrics.annahmequote}
            viewRate={metrics.viewRate}
            antwortquoteVideo={metrics.antwortquoteVideo}
            terminquote={metrics.terminquote}
          />
        </CardContent>
      </Card>
    </div>
  );
}
