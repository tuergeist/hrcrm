"use client";

import { useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  buildOutreachMessage,
  type OutreachChannel,
  type OutreachMessage,
  type OutreachMessageInput,
} from "@/lib/outreach-message";
import { cn } from "@/lib/utils";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copied ? "Kopiert" : label}
    </Button>
  );
}

type Props = {
  /** Channel the message goes out on - a switch invalidates the draft. */
  channel: OutreachChannel;
  /** Collects the current form state into the builder's input. */
  build: (channel: OutreachChannel) => OutreachMessageInput;
  /** Label of the body field, e.g. "Notiz zur Anfrage". */
  bodyLabel: string;
  /** What the operator does with the copied text. */
  hint: string;
  rows?: number;
  /** Keeps field ids unique when several drafts share a page. */
  idPrefix?: string;
};

/**
 * The "Vorschlag erstellen" box, shared by every step of the sequence: a
 * generated draft the operator edits, copies, and sends from LinkedIn or
 * their mail client. Nothing here is persisted - the sent text lives where
 * it was sent.
 */
export function MessageDraft({
  channel,
  build,
  bodyLabel,
  hint,
  rows = 7,
  idPrefix = "draft",
}: Props) {
  const [draft, setDraft] = useState<OutreachMessage | null>(null);
  const [draftChannel, setDraftChannel] = useState<OutreachChannel | null>(null);
  // The unedited text of the current draft - lets a channel switch refresh
  // a draft the operator hasn't touched without discarding one they have.
  const [pristine, setPristine] = useState<string | null>(null);

  function generate() {
    const message = buildOutreachMessage(build(channel));
    setDraft(message);
    setDraftChannel(channel);
    setPristine(message.body);
  }

  const edited = draft != null && draft.body !== pristine;
  const stale = draft != null && draftChannel !== channel;
  const overLimit = draft?.limit != null && draft.body.length > draft.limit;

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="self-start"
        onClick={generate}
      >
        <Sparkles className="size-4" />
        {draft ? "Vorschlag neu erstellen" : "Vorschlag erstellen"}
      </Button>

      {draft && (
        <div className="flex flex-col gap-2 rounded-md border p-3">
          {stale && (
            <span className="text-destructive">
              Der Vorschlag wurde für den anderen Kanal erstellt — neu erstellen
              oder Text anpassen.
            </span>
          )}

          {draft.subject != null && (
            <>
              <Label htmlFor={`${idPrefix}-subject`}>Betreff</Label>
              <div className="flex gap-2">
                <Input
                  id={`${idPrefix}-subject`}
                  value={draft.subject}
                  onChange={(e) =>
                    setDraft({ ...draft, subject: e.target.value })
                  }
                />
                <CopyButton text={draft.subject} label="Kopieren" />
              </div>
            </>
          )}

          <Label htmlFor={`${idPrefix}-body`}>{bodyLabel}</Label>
          <Textarea
            id={`${idPrefix}-body`}
            value={draft.body}
            rows={draft.subject != null ? rows + 4 : rows}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          />

          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={draft.body} label="Text kopieren" />
            {draft.limit != null && (
              <span
                className={cn(
                  "tabular-nums",
                  overLimit ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {draft.body.length}/{draft.limit} Zeichen
                {overLimit && " — LinkedIn schneidet ab"}
              </span>
            )}
            {edited && !stale && (
              <span className="text-muted-foreground">bearbeitet</span>
            )}
          </div>

          <p className="text-muted-foreground">{hint}</p>
        </div>
      )}
    </div>
  );
}
