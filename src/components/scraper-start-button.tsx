"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/**
 * Disables itself the instant the form submits (useFormStatus's pending
 * state), before the server round-trip even completes - the server-derived
 * `alreadyActive` alone only updates once the page re-renders after the
 * action returns, which leaves a brief window where a real double-click
 * could submit twice. Both signals combined cover: not-yet-submitted vs.
 * mid-request vs. a run that's genuinely already active.
 */
export function ScraperStartButton({
  alreadyActive,
}: {
  alreadyActive: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={alreadyActive || pending}>
      {pending ? "Wird gestartet…" : "Scraper starten"}
    </Button>
  );
}
