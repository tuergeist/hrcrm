"use client";

import { Button } from "@/components/ui/button";
import type { OutreachChannel } from "@/lib/outreach-message";
import { cn } from "@/lib/utils";

const CHANNELS: { value: OutreachChannel; label: string }[] = [
  { value: "LINKEDIN", label: "LinkedIn" },
  { value: "EMAIL", label: "E-Mail" },
];

/**
 * Kanal as a two-button group instead of a dropdown: both options are
 * visible without opening anything, and LinkedIn - the default first
 * contact (readme.md "Rahmen") - reads as the preselected one.
 */
export function ChannelPicker({
  value,
  onChange,
  name,
  idPrefix,
}: {
  value: OutreachChannel;
  onChange: (channel: OutreachChannel) => void;
  /** When set, the choice is submitted under this form field name. */
  name?: string;
  idPrefix: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">Kanal</span>
      <div className="flex w-fit overflow-hidden rounded-md border">
        {CHANNELS.map((channel, index) => (
          <Button
            key={channel.value}
            id={`${idPrefix}-${channel.value}`}
            type="button"
            size="sm"
            variant={value === channel.value ? "default" : "ghost"}
            aria-pressed={value === channel.value}
            className={cn("rounded-none", index > 0 && "border-l")}
            onClick={() => onChange(channel.value)}
          >
            {channel.label}
          </Button>
        ))}
      </div>
      {name && <input type="hidden" name={name} value={value} />}
    </div>
  );
}
