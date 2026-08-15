import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

type Props = {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
};

/**
 * Reusable "nothing here" presentational component (research.md §5),
 * replacing the bare "keine X" text every page hand-rolled today.
 */
export function EmptyState({ icon, title, description, action }: Props) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
        {icon}
        <div className="font-medium">{title}</div>
        <div className="text-sm text-muted-foreground">{description}</div>
        {action}
      </CardContent>
    </Card>
  );
}
