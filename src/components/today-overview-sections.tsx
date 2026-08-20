import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import { FollowUpForm } from "@/components/follow-up-form";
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
            <FollowUpForm
              action={recordFollowUpDone.bind(null, entry.sequenceId)}
              todayIso={todayIso()}
              followUpNumber={entry.followUpNumber}
              companyName={entry.companyName}
              contactName={entry.contactName}
              vacancyTitle={entry.vacancyTitle}
              videoChannel={entry.channel}
              idPrefix={`today-fu-${entry.sequenceId}-${entry.followUpNumber}`}
            />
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
