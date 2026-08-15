import Link from "next/link";
import type { PipelineStage } from "@/generated/prisma/enums";
import type { PipelineBoardEntry } from "@/server/db/outreach-sequence";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const STAGE_LABELS: Record<PipelineStage, string> = {
  RECHERCHIERT: "Recherchiert",
  ANGEFRAGT: "Angefragt",
  VERNETZT: "Vernetzt",
  VIDEO_RAUS: "Video raus",
  IM_GESPRAECH: "Im Gespräch",
  ANGEBOT: "Angebot",
};

const STAGE_ORDER: PipelineStage[] = [
  "RECHERCHIERT",
  "ANGEFRAGT",
  "VERNETZT",
  "VIDEO_RAUS",
  "IM_GESPRAECH",
  "ANGEBOT",
];

type Props = {
  board: Record<PipelineStage, PipelineBoardEntry[]>;
};

/**
 * Read-only board, six columns (one per PipelineStage). No drag-and-drop
 * (research.md §1, FR-016) - cards link to the company detail page, every
 * stage transition happens through a defined action there.
 */
export function PipelineBoard({ board }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {STAGE_ORDER.map((stage) => (
        <div key={stage} className="flex flex-col gap-2">
          <h2 className="flex items-center justify-between text-sm font-semibold">
            {STAGE_LABELS[stage]}
            <Badge variant="secondary">{board[stage].length}</Badge>
          </h2>
          <div className="flex flex-col gap-2">
            {board[stage].map((entry) => (
              <Link key={entry.sequenceId} href={`/companies/${entry.companyId}`}>
                <Card size="sm" className="hover:ring-foreground/30">
                  <CardHeader>
                    <CardTitle className="text-sm">{entry.companyName}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-1 text-xs text-muted-foreground">
                    <span>{entry.location}</span>
                    <span>{entry.vacancyTitle ?? "keine Vakanz"}</span>
                    <span>{entry.activeContactName ?? "kein Ansprechpartner"}</span>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
