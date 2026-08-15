import Link from "next/link";
import type { PipelineStage } from "@/generated/prisma/enums";
import type { PipelineBoardEntry } from "@/server/db/outreach-sequence";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { cn } from "@/lib/utils";
import { STAGE_COLORS, STAGE_LABELS, STAGE_ORDER } from "@/lib/pipeline-stage";
import {
  acceptConnectionRequest,
  recordCompanyResponse,
  sendConnectionRequest,
} from "@/app/companies/[id]/actions";

type Props = {
  board: Record<PipelineStage, PipelineBoardEntry[]>;
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The one-click quick action for this card, if its stage/data state has
 * one (research.md §4, contracts/reads-and-actions.md) - three stages only,
 * each bound with a sensible date/channel default instead of an open form.
 * Every other card falls back to the plain link to its detail page.
 */
function QuickAction({
  stage,
  entry,
}: {
  stage: PipelineStage;
  entry: PipelineBoardEntry;
}) {
  if (
    stage === "RECHERCHIERT" &&
    entry.qualified === true &&
    entry.activeContactName != null &&
    !entry.connectionRequestSent
  ) {
    return (
      <form
        action={sendConnectionRequest.bind(
          null,
          entry.companyId,
          entry.sequenceId,
        )}
      >
        <input type="hidden" name="requestedAt" value={todayIso()} />
        <input type="hidden" name="channel" value="LINKEDIN" />
        <Button type="submit" size="sm" variant="outline" className="w-full">
          Anfrage senden
        </Button>
      </form>
    );
  }

  if (
    stage === "ANGEFRAGT" &&
    entry.connectionRequestSent &&
    !entry.connectionRequestAccepted
  ) {
    return (
      <form
        action={acceptConnectionRequest.bind(
          null,
          entry.companyId,
          entry.sequenceId,
        )}
      >
        <input type="hidden" name="acceptedAt" value={todayIso()} />
        <Button type="submit" size="sm" variant="outline" className="w-full">
          Annahme erfassen
        </Button>
      </form>
    );
  }

  if (stage === "VIDEO_RAUS" && entry.videoViewed && !entry.responded) {
    return (
      <form
        action={recordCompanyResponse.bind(
          null,
          entry.companyId,
          entry.sequenceId,
        )}
      >
        <input type="hidden" name="respondedAt" value={todayIso()} />
        <input type="hidden" name="channel" value="LINKEDIN" />
        <Button type="submit" size="sm" variant="outline" className="w-full">
          Antwort erhalten
        </Button>
      </form>
    );
  }

  return null;
}

/**
 * Read-only board, six columns (one per PipelineStage). No drag-and-drop
 * (research.md §1, FR-016) - cards link to the company detail page, every
 * stage transition happens through a defined action there (plus the three
 * quick actions above, research.md §4).
 */
export function PipelineBoard({ board }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {STAGE_ORDER.map((stage) => (
        <div key={stage} className="flex flex-col gap-2">
          <h2
            className={cn(
              "flex items-center justify-between rounded-md border px-2 py-1 text-sm font-semibold",
              STAGE_COLORS[stage].bg,
              STAGE_COLORS[stage].border,
              STAGE_COLORS[stage].text,
            )}
          >
            {STAGE_LABELS[stage]}
            <Badge variant="secondary">{board[stage].length}</Badge>
          </h2>
          <div className="flex flex-col gap-2">
            {board[stage].length === 0 && (
              <EmptyState
                title="Keine Firmen"
                description={`Aktuell keine Firma in "${STAGE_LABELS[stage]}".`}
              />
            )}
            {board[stage].map((entry) => (
              <Card key={entry.sequenceId} size="sm" className="hover:ring-foreground/30">
                <Link href={`/companies/${entry.companyId}`} className="contents">
                  <CardHeader>
                    <CardTitle className="text-sm">{entry.companyName}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-1 text-xs text-muted-foreground">
                    <span>{entry.location}</span>
                    <span>{entry.vacancyTitle ?? "keine Vakanz"}</span>
                    <span>{entry.activeContactName ?? "kein Ansprechpartner"}</span>
                  </CardContent>
                </Link>
                <CardFooter className="border-t-0 bg-transparent p-0 px-(--card-spacing) has-[form]:pt-0">
                  <QuickAction stage={stage} entry={entry} />
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
