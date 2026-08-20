"use client";

import { Undo2 } from "lucide-react";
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
import { UNDO_LABELS, type UndoableStep } from "@/lib/undo-step";

/**
 * Takes back the last recorded step, after saying exactly what will be
 * deleted. Confirmed rather than instant: the undo itself removes data.
 */
export function UndoStepButton({
  action,
  step,
}: {
  action: () => void;
  step: UndoableStep;
}) {
  const { label, removes } = UNDO_LABELS[step];

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button type="button" size="sm" variant="outline">
            <Undo2 className="size-4" />
            {label}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{label}?</DialogTitle>
          <DialogDescription>{removes}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose
            render={
              <Button type="button" size="sm" variant="outline">
                Abbrechen
              </Button>
            }
          />
          <form action={action}>
            <Button type="submit" size="sm" variant="destructive">
              {label}
            </Button>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
