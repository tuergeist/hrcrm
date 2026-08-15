import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/empty-state";
import type { TodayOverview } from "@/server/db/today";
import { recordFollowUpDone } from "@/app/follow-ups/actions";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("de-DE");
}

function DueFollowUpsSection({
  entries,
}: {
  entries: TodayOverview["dueFollowUps"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Fällige Follow-ups</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {entries.length === 0 && (
          <div className="text-muted-foreground">Keine fälligen Follow-ups.</div>
        )}
        {entries.map((entry) => (
          <div
            key={`${entry.sequenceId}-${entry.followUpNumber}`}
            className="flex flex-col gap-2 border-b pb-3 last:border-0 last:pb-0"
          >
            <div>
              <Link
                href={`/companies/${entry.companyId}`}
                className="text-primary underline-offset-4 hover:underline"
              >
                {entry.companyName}
              </Link>
              {" — "}
              {entry.followUpNumber}
            </div>
            <div className="text-muted-foreground">
              Video gesendet am {formatDate(entry.videoSentAt)}
            </div>
            <form
              action={recordFollowUpDone.bind(null, entry.sequenceId)}
              className="flex flex-wrap items-end gap-2"
            >
              <input
                type="hidden"
                name="followUpNumber"
                value={entry.followUpNumber}
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`today-sentAt-${entry.sequenceId}`}>
                  Gesendet am
                </Label>
                <Input
                  id={`today-sentAt-${entry.sequenceId}`}
                  name="sentAt"
                  type="date"
                  defaultValue={todayIso()}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`today-channel-${entry.sequenceId}`}>
                  Kanal
                </Label>
                <Select name="channel" defaultValue="LINKEDIN">
                  <SelectTrigger
                    id={`today-channel-${entry.sequenceId}`}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LINKEDIN">LinkedIn</SelectItem>
                    <SelectItem value="EMAIL">E-Mail</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" size="sm">
                erledigt
              </Button>
            </form>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function PendingConnectionRequestsSection({
  entries,
}: {
  entries: TodayOverview["pendingConnectionRequests"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vernetzungsanfragen offen</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {entries.length === 0 && (
          <div className="text-muted-foreground">
            Keine offenen Vernetzungsanfragen.
          </div>
        )}
        {entries.map((entry) => (
          <Link
            key={entry.sequenceId}
            href={`/companies/${entry.companyId}`}
            className="flex flex-col gap-0.5 border-b pb-2 last:border-0 last:pb-0 hover:underline"
          >
            <span className="font-medium text-foreground">
              {entry.companyName}
            </span>
            <span className="text-muted-foreground">
              {entry.location} —{" "}
              {entry.activeContactName ?? "kein Ansprechpartner"}
            </span>
            <span className="text-muted-foreground">
              wartet seit {formatDate(entry.waitingSince)}
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

function PendingVideosSection({
  entries,
}: {
  entries: TodayOverview["pendingVideos"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Videoblock fällig</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {entries.length === 0 && (
          <div className="text-muted-foreground">Kein Videoblock fällig.</div>
        )}
        {entries.map((entry) => (
          <Link
            key={entry.sequenceId}
            href={`/companies/${entry.companyId}`}
            className="flex flex-col gap-0.5 border-b pb-2 last:border-0 last:pb-0 hover:underline"
          >
            <span className="font-medium text-foreground">
              {entry.companyName}
            </span>
            <span className="text-muted-foreground">
              {entry.location} —{" "}
              {entry.activeContactName ?? "kein Ansprechpartner"}
            </span>
            <span className="text-muted-foreground">
              angenommen am {formatDate(entry.acceptedAt)}
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

function UnqualifiedCompaniesSection({
  entries,
}: {
  entries: TodayOverview["unqualifiedCompanies"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Unqualifizierte Recherche-Firmen</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {entries.length === 0 && (
          <div className="text-muted-foreground">
            Keine unqualifizierten Recherche-Firmen.
          </div>
        )}
        {entries.map((entry) => (
          <Link
            key={entry.companyId}
            href={`/companies/${entry.companyId}`}
            className="flex flex-col gap-0.5 border-b pb-2 last:border-0 last:pb-0 hover:underline"
          >
            <span className="font-medium text-foreground">
              {entry.companyName}
            </span>
            <span className="text-muted-foreground">{entry.location}</span>
            <span className="text-muted-foreground">
              {entry.earliestVacancyOnlineSince
                ? `Vakanz online seit ${formatDate(entry.earliestVacancyOnlineSince)}`
                : "keine Vakanz"}
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

export function TodayOverviewSections({
  overview,
}: {
  overview: TodayOverview;
}) {
  const nothingDue =
    overview.dueFollowUps.length === 0 &&
    overview.pendingConnectionRequests.length === 0 &&
    overview.pendingVideos.length === 0 &&
    overview.unqualifiedCompanies.length === 0;

  if (nothingDue) {
    return (
      <EmptyState
        title="Nichts fällig — gute Arbeit"
        description="Aktuell gibt es keine fälligen Follow-ups, offenen Vernetzungsanfragen, fälligen Videos oder unqualifizierten Recherche-Firmen."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <DueFollowUpsSection entries={overview.dueFollowUps} />
      <PendingConnectionRequestsSection
        entries={overview.pendingConnectionRequests}
      />
      <PendingVideosSection entries={overview.pendingVideos} />
      <UnqualifiedCompaniesSection entries={overview.unqualifiedCompanies} />
    </div>
  );
}
