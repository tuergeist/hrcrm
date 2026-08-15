import type { ReactNode } from "react";

type Props = {
  title: string;
  actions?: ReactNode;
};

/**
 * Shared page heading (research.md §5), replacing the
 * `<h1 className="text-xl font-semibold">...</h1>` every page hand-rolled
 * today so heading typography/spacing is defined once (FR-008).
 */
export function PageHeader({ title, actions }: Props) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h1 className="text-xl font-semibold">{title}</h1>
      {actions}
    </div>
  );
}
