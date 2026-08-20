"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ChannelPicker } from "@/components/channel-picker";
import {
  buildOutreachMessage,
  daysOnline,
  type OutreachChannel,
  type OutreachMessage,
} from "@/lib/outreach-message";
import { cn } from "@/lib/utils";

type Props = {
  action: (formData: FormData) => void;
  todayIso: string;
  companyName: string;
  contactName: string | null;
  contactLinkedInUrl: string | null;
  vacancyTitle: string | null;
  /** ISO date the vacancy went online; used for the "seit N Tagen" clause. */
  vacancyOnlineSince: string | null;
};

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

/**
 * The "Vernetzungsanfrage senden" step (FR-006): channel as a button group,
 * a generated draft note to copy into LinkedIn, and the date that actually
 * advances the pipeline stage. The draft is deliberately not persisted -
 * it is a starting point for the operator, the sent text lives in LinkedIn.
 */
export function ConnectionRequestForm({
  action,
  todayIso,
  companyName,
  contactName,
  contactLinkedInUrl,
  vacancyTitle,
  vacancyOnlineSince,
}: Props) {
  const [channel, setChannel] = useState<OutreachChannel>("LINKEDIN");
  const [draft, setDraft] = useState<OutreachMessage | null>(null);
  // The unedited text of the current draft - lets a channel switch refresh
  // a draft the operator hasn't touched without discarding one they have.
  const [pristine, setPristine] = useState<string | null>(null);

  function generate(forChannel: OutreachChannel) {
    const message = buildOutreachMessage({
      channel: forChannel,
      companyName,
      contactName,
      vacancyTitle,
      vacancyOnlineSinceDays: daysOnline(vacancyOnlineSince, new Date()),
    });
    setDraft(message);
    setPristine(message.body);
  }

  function changeChannel(next: OutreachChannel) {
    setChannel(next);
    if (draft && draft.body === pristine) generate(next);
  }

  const edited = draft != null && draft.body !== pristine;
  const staleForChannel =
    draft != null && draft.consentWarning !== (channel === "EMAIL");
  const overLimit =
    draft?.limit != null && draft.body.length > draft.limit;

  return (
    <div className="flex flex-col gap-3">
      {channel === "EMAIL" && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/40 px-3 py-2 text-destructive">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            Kalt-Mail ist nur mit vorliegender Einwilligung zulässig (§ 7 UWG).
            Ohne Einwilligung geht der Erstkontakt über LinkedIn.
          </span>
        </div>
      )}

      <form action={action} className="flex flex-col gap-3">
        <ChannelPicker
          value={channel}
          onChange={changeChannel}
          name="channel"
          idPrefix="cr-channel"
        />

        <div className="flex flex-wrap items-end gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => generate(channel)}>
            <Sparkles className="size-4" />
            {draft ? "Vorschlag neu erstellen" : "Vorschlag erstellen"}
          </Button>
          {contactLinkedInUrl && (
            <a
              href={contactLinkedInUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button type="button" size="sm" variant="outline">
                <ExternalLink className="size-4" />
                Profil öffnen
              </Button>
            </a>
          )}
        </div>

        {draft && (
          <div className="flex flex-col gap-2 rounded-md border p-3">
            {staleForChannel && (
              <span className="text-destructive">
                Der Vorschlag wurde für den anderen Kanal erstellt — neu
                erstellen oder Text anpassen.
              </span>
            )}

            {draft.subject != null && (
              <>
                <Label htmlFor="draft-subject">Betreff</Label>
                <div className="flex gap-2">
                  <Input
                    id="draft-subject"
                    value={draft.subject}
                    onChange={(e) =>
                      setDraft({ ...draft, subject: e.target.value })
                    }
                  />
                  <CopyButton text={draft.subject} label="Kopieren" />
                </div>
              </>
            )}

            <Label htmlFor="draft-body">
              {channel === "EMAIL" ? "Nachricht" : "Notiz zur Anfrage"}
            </Label>
            <Textarea
              id="draft-body"
              value={draft.body}
              rows={channel === "EMAIL" ? 12 : 7}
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
              {edited && !staleForChannel && (
                <span className="text-muted-foreground">bearbeitet</span>
              )}
            </div>

            <p className="text-muted-foreground">
              Der Text wird nicht gespeichert. Kopieren, dort einfügen,
              abschicken — danach unten das Datum erfassen.
            </p>
          </div>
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
    </div>
  );
}
