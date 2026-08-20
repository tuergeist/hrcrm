import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FollowUpForm } from "@/components/follow-up-form";
import { getDueFollowUps } from "@/server/db/follow-up";
import { recordFollowUpDone } from "./actions";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default async function FollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const onDate = date ? new Date(date) : new Date();
  const due = await getDueFollowUps(onDate);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Follow-ups" />

      <form method="get" className="flex items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="date">Datum</Label>
          <Input
            id="date"
            name="date"
            type="date"
            defaultValue={date ?? todayIso()}
          />
        </div>
        <Button type="submit" size="sm" variant="outline">
          Anzeigen
        </Button>
      </form>

      {due.length === 0 && (
        <EmptyState
          title="Keine fälligen Follow-ups"
          description="Für das gewählte Datum ist kein Follow-up fällig."
        />
      )}

      <div className="flex flex-col gap-3">
        {due.map((entry) => (
          <Card key={`${entry.sequenceId}-${entry.followUpNumber}`}>
            <CardHeader>
              <CardTitle className="text-base">
                <Link
                  href={`/companies/${entry.companyId}`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {entry.companyName}
                </Link>
                {" — "}
                {entry.followUpNumber}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <div className="text-muted-foreground">
                Video gesendet am{" "}
                {new Date(entry.videoSentAt).toLocaleDateString("de-DE")}
              </div>
              <FollowUpForm
                action={recordFollowUpDone.bind(null, entry.sequenceId)}
                todayIso={todayIso()}
                followUpNumber={entry.followUpNumber}
                companyName={entry.companyName}
                contactName={entry.contactName}
                vacancyTitle={entry.vacancyTitle}
                videoChannel={entry.channel}
                idPrefix={`fu-${entry.sequenceId}-${entry.followUpNumber}`}
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
