"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ChannelPicker } from "@/components/channel-picker";
import { MessageDraft } from "@/components/message-draft";
import type { OutreachChannel } from "@/lib/outreach-message";

type Props = {
  action: (formData: FormData) => void;
  todayIso: string;
  followUpNumber: "FU1" | "FU2";
  companyName: string;
  contactName: string | null;
  vacancyTitle: string | null;
  /** Channel the video went out on - the follow-up uses the same one. */
  videoChannel: OutreachChannel;
  /** Unique per card; several follow-ups share one page. */
  idPrefix: string;
};

/**
 * Steps 3 and 4 of the sequence (FR-010). The observation (day 4) and the
 * whitepaper link (day 10) only feed the draft - they are not stored, the
 * sent text lives where it was sent.
 */
export function FollowUpForm({
  action,
  todayIso,
  followUpNumber,
  companyName,
  contactName,
  vacancyTitle,
  videoChannel,
  idPrefix,
}: Props) {
  const [channel, setChannel] = useState<OutreachChannel>(videoChannel);
  const [observation, setObservation] = useState("");
  const [whitepaperUrl, setWhitepaperUrl] = useState("");
  const isFirst = followUpNumber === "FU1";

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="followUpNumber" value={followUpNumber} />

      <p className="text-muted-foreground">
        {isFirst
          ? "Neuer Inhalt statt Erinnerung: eine Zahl oder Beobachtung, die für die Rolle neu ist."
          : "Der Abschluss. Er schließt wirklich — und wird deshalb am häufigsten beantwortet."}
      </p>

      {isFirst ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-observation`}>Beobachtung</Label>
          <Textarea
            id={`${idPrefix}-observation`}
            value={observation}
            onChange={(e) => setObservation(e.target.value)}
            rows={2}
            placeholder="z. B. Time-to-Hire für kaufmännische Rollen liegt bei rund vier Monaten."
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-whitepaper`}>Link zum Leitfaden</Label>
          <Input
            id={`${idPrefix}-whitepaper`}
            type="url"
            value={whitepaperUrl}
            onChange={(e) => setWhitepaperUrl(e.target.value)}
          />
        </div>
      )}

      <ChannelPicker
        value={channel}
        onChange={setChannel}
        name="channel"
        idPrefix={`${idPrefix}-channel`}
      />
      {channel !== videoChannel && (
        <span className="text-destructive">
          Das Video lief über {videoChannel === "EMAIL" ? "E-Mail" : "LinkedIn"}{" "}
          — nie zwei Kanäle gleichzeitig.
        </span>
      )}

      <MessageDraft
        channel={channel}
        idPrefix={idPrefix}
        build={(ch) => ({
          step: isFirst ? "FOLLOW_UP_1" : "FOLLOW_UP_2",
          channel: ch,
          companyName,
          contactName,
          vacancyTitle,
          observation,
          whitepaperUrl,
        })}
        bodyLabel="Nachricht"
        hint={
          isFirst
            ? "Kommt eine Antwort — auch „gerade kein Bedarf“ — sofort raus aus der Sequenz."
            : "Danach ist Schluss. Wiedervorlage in drei Monaten."
        }
        rows={5}
      />

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-sentAt`}>Gesendet am</Label>
          <Input
            id={`${idPrefix}-sentAt`}
            name="sentAt"
            type="date"
            defaultValue={todayIso}
            required
          />
        </div>
        <Button type="submit" size="sm">
          erledigt
        </Button>
      </div>
    </form>
  );
}
