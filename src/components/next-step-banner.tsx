import { ArrowRight } from "lucide-react";
import { NEXT_ACTION_GUIDE, type NextActionId } from "@/lib/next-action";
import { UNDO_LABELS, type UndoableStep } from "@/lib/undo-step";
import { UndoStepButton } from "@/components/undo-step-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

/**
 * The "was jetzt zu tun ist" header on the company detail page: turns
 * `getNextAction`'s result into an explicit instruction, so the highlighted
 * card below isn't the only cue about what the operator should do.
 */
export function NextStepBanner({
  nextAction,
  undoableStep,
  undoAction,
}: {
  nextAction: NextActionId;
  /** Most recently recorded step, if any - offered for taking back. */
  undoableStep?: UndoableStep | null;
  undoAction?: () => void;
}) {
  const guide = NEXT_ACTION_GUIDE[nextAction];

  return (
    <Card className="border-primary bg-primary/5">
      <CardContent className="flex flex-col gap-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Nächster Schritt</Badge>
          <span className="font-medium">{guide.label}</span>
          {guide.when && (
            <span className="text-muted-foreground">— {guide.when}</span>
          )}
        </div>
        <p>{guide.what}</p>
        <ol className="flex flex-col gap-1 text-muted-foreground">
          {guide.how.map((step, index) => (
            <li key={step} className="flex gap-2">
              <span className="text-primary tabular-nums">{index + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        {undoableStep && undoAction && (
          <>
            <Separator className="my-1" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">
                Zuletzt erfasst: {UNDO_LABELS[undoableStep].recorded}
              </span>
              <UndoStepButton action={undoAction} step={undoableStep} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The same instruction inline in the card that carries the form - the
 * banner is at the top of the page and scrolls out of view on long
 * companies.
 */
export function SectionHint({ nextAction }: { nextAction: NextActionId }) {
  const guide = NEXT_ACTION_GUIDE[nextAction];

  return (
    <div className="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-muted-foreground">
      <ArrowRight className="mt-0.5 size-4 shrink-0 text-primary" />
      <span>{guide.what}</span>
    </div>
  );
}
