import type { PipelineStage } from "@/generated/prisma/enums";
import type { CompanyDetail } from "@/server/db/company";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

const STAGE_LABELS: Record<PipelineStage, string> = {
  RECHERCHIERT: "Recherchiert",
  ANGEFRAGT: "Angefragt",
  VERNETZT: "Vernetzt",
  VIDEO_RAUS: "Video raus",
  IM_GESPRAECH: "Im Gespräch",
  ANGEBOT: "Angebot",
};

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "-";
  return new Date(date).toLocaleDateString("de-DE");
}

export function CompanySection({ company }: { company: CompanyDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Firma</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm">
        <div className="font-medium">{company.name}</div>
        <div className="text-muted-foreground">{company.location}</div>
        {company.website && (
          <a
            href={company.website}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline-offset-4 hover:underline"
          >
            {company.website}
          </a>
        )}
        {company.employeeCountEstimate != null && (
          <div>Mitarbeiter (geschätzt): {company.employeeCountEstimate}</div>
        )}
        <div>Quelle: {company.source}</div>
        <div className="flex items-center gap-2">
          Qualifikation:
          {company.qualified === true && <Badge>qualifiziert</Badge>}
          {company.qualified === false && (
            <Badge variant="destructive">
              ausgeschlossen{company.exclusionReason ? ` (${company.exclusionReason})` : ""}
            </Badge>
          )}
          {company.qualified == null && <Badge variant="outline">offen</Badge>}
        </div>
        {company.exclusionReasonNote && (
          <div className="text-muted-foreground">{company.exclusionReasonNote}</div>
        )}
      </CardContent>
    </Card>
  );
}

export function VacancySection({ company }: { company: CompanyDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vakanzen</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {company.vacancies.length === 0 && (
          <div className="text-muted-foreground">keine Vakanz</div>
        )}
        {company.vacancies.map((v) => (
          <div key={v.id} className="flex flex-col">
            <a
              href={v.listingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-4 hover:underline"
            >
              {v.title}
            </a>
            <span className="text-muted-foreground">
              online seit {formatDate(v.onlineSince)}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function ContactSection({ company }: { company: CompanyDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Kontakte</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {company.contacts.length === 0 && (
          <div className="text-muted-foreground">kein Ansprechpartner</div>
        )}
        {company.contacts.map((c) => (
          <div key={c.id} className="flex flex-col gap-0.5 border-b pb-2 last:border-0 last:pb-0">
            <div className="flex items-center gap-2 font-medium">
              {c.name}
              {c.isActive && <Badge>aktiv</Badge>}
              {c.isManagingDirector && <Badge variant="secondary">GF</Badge>}
            </div>
            <div className="text-muted-foreground">{c.position}</div>
            <a
              href={c.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-4 hover:underline"
            >
              {c.linkedinUrl}
            </a>
            {c.email && <div>{c.email}</div>}
            {c.phone && <div>{c.phone}</div>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function StageHistorySection({ company }: { company: CompanyDetail }) {
  const { activeSequence, closedSequences } = company;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Stufenverlauf</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {activeSequence ? (
          <div className="flex flex-col gap-1">
            <div className="font-medium">
              Aktuelle Sequenz #{activeSequence.sequenceNumber}: {STAGE_LABELS[activeSequence.currentStage]}
            </div>
            <ul className="flex flex-col gap-0.5 text-muted-foreground">
              {activeSequence.stageChanges.map((change) => (
                <li key={change.id}>
                  {formatDate(change.changedAt)} — {STAGE_LABELS[change.stage]}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="text-muted-foreground">keine aktive Sequenz</div>
        )}

        {closedSequences.length > 0 && (
          <div className="flex flex-col gap-2">
            <Separator />
            <div className="font-medium">Vorherige Sequenzen</div>
            {closedSequences.map((seq) => (
              <div key={seq.id} className="flex flex-col text-muted-foreground">
                <span>
                  Sequenz #{seq.sequenceNumber} — {STAGE_LABELS[seq.currentStage]}
                </span>
                {seq.closure && (
                  <span>
                    Abschluss: {seq.closure.result} am {formatDate(seq.closure.closedAt)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function CompanyDetailSections({ company }: { company: CompanyDetail }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <CompanySection company={company} />
      <VacancySection company={company} />
      <ContactSection company={company} />
      <StageHistorySection company={company} />
    </div>
  );
}

