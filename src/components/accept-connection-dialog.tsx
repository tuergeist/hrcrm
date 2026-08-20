"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OutreachChannel } from "@/lib/outreach-message";

type Props = {
  action: (formData: FormData) => void;
  todayIso: string;
  contactName: string | null;
  /** Channel the request went out on - decides what is being asked. */
  channel: OutreachChannel;
};

/**
 * Recording the acceptance moves the company into the Friday video block,
 * so it shouldn't happen on a stray click: the dialog asks the one question
 * the operator has to answer from LinkedIn or their inbox first.
 */
export function AcceptConnectionDialog({
  action,
  todayIso,
  contactName,
  channel,
}: Props) {
  const who = contactName ?? "die Person";
  const question =
    channel === "EMAIL"
      ? `Hat ${who} auf die E-Mail geantwortet?`
      : `Hat ${who} die Vernetzungsanfrage angenommen?`;

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button type="button" size="sm" className="self-start">
            Annahme erfassen
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <form action={action} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{question}</DialogTitle>
            <DialogDescription>
              {channel === "EMAIL"
                ? "Erst nach einer Antwort erfassen — sonst bleibt die Firma auf „Angefragt“."
                : "Erst nach der Annahme erfassen — sonst bleibt die Firma auf „Angefragt“."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="acceptedAt">
              {channel === "EMAIL" ? "Geantwortet am" : "Angenommen am"}
            </Label>
            <Input
              id="acceptedAt"
              name="acceptedAt"
              type="date"
              defaultValue={todayIso}
              required
            />
          </div>

          <DialogFooter>
            <DialogClose
              render={
                <Button type="button" size="sm" variant="outline">
                  Noch nicht
                </Button>
              }
            />
            <Button type="submit" size="sm">
              {channel === "EMAIL" ? "Ja, geantwortet" : "Ja, angenommen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
