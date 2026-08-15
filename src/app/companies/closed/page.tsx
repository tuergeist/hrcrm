import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listClosedSequences } from "@/server/db/outreach-sequence";

const RESULT_LABELS: Record<string, string> = {
  TERMIN: "Termin vereinbart",
  ABSAGE: "Absage",
  KEINE_REAKTION: "Keine Reaktion",
};

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "-";
  return new Date(date).toLocaleDateString("de-DE");
}

export default async function ClosedCompaniesPage() {
  const closed = await listClosedSequences();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Archiv</h1>

      {closed.length === 0 && (
        <div className="text-sm text-muted-foreground">
          Keine abgeschlossenen Sequenzen.
        </div>
      )}

      <div className="flex flex-col gap-3">
        {closed.map((sequence) => (
          <Link key={sequence.id} href={`/companies/${sequence.companyId}`}>
            <Card className="hover:ring-foreground/30">
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base">
                  {sequence.company.name}
                  {sequence.closure && (
                    <Badge variant="secondary">
                      {RESULT_LABELS[sequence.closure.result] ??
                        sequence.closure.result}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
                <span>{sequence.company.location}</span>
                <span>Sequenz #{sequence.sequenceNumber}</span>
                {sequence.closure && (
                  <span>am {formatDate(sequence.closure.closedAt)}</span>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
