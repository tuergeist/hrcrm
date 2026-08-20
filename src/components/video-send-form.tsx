"use client";

import { useState } from "react";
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
  vacancyTitle: string | null;
  /** Channel the connection request went out on. */
  requestChannel: OutreachChannel;
};

/**
 * Step 2 of the sequence (FR-007): the Loom link plus the message that
 * carries it. The channel defaults to the one the request went out on -
 * the sequence never runs on two channels at once.
 */
export function VideoSendForm({
  action,
  todayIso,
  companyName,
  contactName,
  vacancyTitle,
  requestChannel,
}: Props) {
  const [channel, setChannel] = useState<OutreachChannel>(requestChannel);
  const [loomUrl, setLoomUrl] = useState("");

  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="hook">Aufhänger</Label>
        <Input
          id="hook"
          name="hook"
          placeholder="Die eine Beobachtung aus der Anzeige"
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="loomUrl">Loom-Link</Label>
        <Input
          id="loomUrl"
          name="loomUrl"
          type="url"
          value={loomUrl}
          onChange={(e) => setLoomUrl(e.target.value)}
          required
        />
      </div>

      <ChannelPicker
        value={channel}
        onChange={setChannel}
        name="channel"
        idPrefix="video-channel"
      />
      {channel !== requestChannel && (
        <span className="text-destructive">
          Die Anfrage lief über{" "}
          {requestChannel === "EMAIL" ? "E-Mail" : "LinkedIn"} — nie zwei Kanäle
          gleichzeitig.
        </span>
      )}

      <MessageDraft
        channel={channel}
        build={(ch) => ({
          step: "VIDEO_MESSAGE",
          channel: ch,
          companyName,
          contactName,
          vacancyTitle,
          loomUrl,
        })}
        bodyLabel="Nachricht zum Video"
        hint="Die Nachricht verkauft nur den Klick, nicht die Leistung. Kurz halten."
        rows={5}
      />

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sentAt">Gesendet am</Label>
          <Input
            id="sentAt"
            name="sentAt"
            type="date"
            defaultValue={todayIso}
            required
          />
        </div>
        <Button type="submit" size="sm">
          Video erfassen
        </Button>
      </div>
    </form>
  );
}
