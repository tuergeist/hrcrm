"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChannelPicker } from "@/components/channel-picker";
import { MessageDraft } from "@/components/message-draft";
import type { OutreachChannel } from "@/lib/outreach-message";

type Props = {
  action: (formData: FormData) => void;
  todayIso: string;
  companyName: string;
  contactName: string | null;
  contactLinkedInUrl: string | null;
  vacancyTitle: string | null;
};

/**
 * Step 1 of the sequence (FR-006): channel, a draft note to copy into
 * LinkedIn, and the date that advances the pipeline stage.
 */
export function ConnectionRequestForm({
  action,
  todayIso,
  companyName,
  contactName,
  contactLinkedInUrl,
  vacancyTitle,
}: Props) {
  const [channel, setChannel] = useState<OutreachChannel>("LINKEDIN");

  return (
    <form action={action} className="flex flex-col gap-3">
      <ChannelPicker
        value={channel}
        onChange={setChannel}
        name="channel"
        idPrefix="cr-channel"
      />

      <MessageDraft
        channel={channel}
        build={(ch) => ({
          step: "CONNECTION_REQUEST",
          channel: ch,
          companyName,
          contactName,
          vacancyTitle,
        })}
        bodyLabel={channel === "EMAIL" ? "Nachricht" : "Notiz zur Anfrage"}
        hint="Kein Pitch — der einzige Zweck ist die Annahme. Kopieren, dort einfügen, abschicken, danach unten das Datum erfassen."
      />

      {contactLinkedInUrl && (
        <a
          href={contactLinkedInUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="self-start"
        >
          <Button type="button" size="sm" variant="outline">
            <ExternalLink className="size-4" />
            Profil öffnen
          </Button>
        </a>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="requestedAt">Gesendet am</Label>
          <Input
            id="requestedAt"
            name="requestedAt"
            type="date"
            defaultValue={todayIso}
            required
          />
        </div>
        <Button type="submit" size="sm">
          Anfrage erfassen
        </Button>
      </div>
    </form>
  );
}
