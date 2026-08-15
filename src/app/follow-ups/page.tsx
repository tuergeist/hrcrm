import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
      <h1 className="text-xl font-semibold">Follow-ups</h1>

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
        <div className="text-sm text-muted-foreground">
          Keine fälligen Follow-ups.
        </div>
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
                  <Label htmlFor={`sentAt-${entry.sequenceId}`}>
                    Gesendet am
                  </Label>
                  <Input
                    id={`sentAt-${entry.sequenceId}`}
                    name="sentAt"
                    type="date"
                    defaultValue={todayIso()}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`channel-${entry.sequenceId}`}>Kanal</Label>
                  <Select name="channel" defaultValue="LINKEDIN">
                    <SelectTrigger
                      id={`channel-${entry.sequenceId}`}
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
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
