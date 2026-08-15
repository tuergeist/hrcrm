"use client";

import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/**
 * Root error boundary (Next.js convention, must be a Client Component) -
 * catches uncaught throws from Server Components/Server Actions so FR-009's
 * "verständliche Fehlermeldung statt eines stillen Fehlschlags" holds
 * application-wide without touching every individual action (research.md
 * §5).
 */
export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-16">
      <Alert variant="destructive" className="max-w-md">
        <AlertTitle>Etwas ist schiefgelaufen</AlertTitle>
        <AlertDescription>
          Die Seite konnte nicht geladen werden. Bitte versuchen Sie es erneut.
        </AlertDescription>
      </Alert>
      <Button onClick={() => reset()}>erneut versuchen</Button>
    </div>
  );
}
