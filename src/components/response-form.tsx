"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChannelPicker } from "@/components/channel-picker";
import type { OutreachChannel } from "@/lib/outreach-message";

type Props = {
  action: (formData: FormData) => void;
  todayIso: string;
  /** Channel the sequence ran on - the answer usually arrives there. */
  defaultChannel: OutreachChannel;
};

/**
 * FR-009: any answer - including "gerade kein Bedarf" - ends the sequence
 * and moves the company to "Im Gespräch".
 */
export function ResponseForm({ action, todayIso, defaultChannel }: Props) {
  const [channel, setChannel] = useState<OutreachChannel>(defaultChannel);

  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="respondedAt">Antwort erhalten am</Label>
        <Input
          id="respondedAt"
          name="respondedAt"
          type="date"
          defaultValue={todayIso}
          required
        />
      </div>
      <ChannelPicker
        value={channel}
        onChange={setChannel}
        name="channel"
        idPrefix="response-channel"
      />
      <Button type="submit" size="sm" className="self-start">
        Antwort erfassen
      </Button>
    </form>
  );
}
