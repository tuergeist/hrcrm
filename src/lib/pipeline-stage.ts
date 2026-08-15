import type { PipelineStage } from "@/generated/prisma/enums";

/**
 * Single source for pipeline-stage order/labels/colors (research.md §5) -
 * previously duplicated independently in pipeline-board.tsx and
 * company-detail-sections.tsx (a silent-drift risk this file removes).
 */
export const STAGE_ORDER: PipelineStage[] = [
  "RECHERCHIERT",
  "ANGEFRAGT",
  "VERNETZT",
  "VIDEO_RAUS",
  "IM_GESPRAECH",
  "ANGEBOT",
];

export const STAGE_LABELS: Record<PipelineStage, string> = {
  RECHERCHIERT: "Recherchiert",
  ANGEFRAGT: "Angefragt",
  VERNETZT: "Vernetzt",
  VIDEO_RAUS: "Video raus",
  IM_GESPRAECH: "Im Gespräch",
  ANGEBOT: "Angebot",
};

/**
 * The `dataviz` skill's validated default categorical palette, slots 1-6
 * in fixed order (blue, orange, aqua, yellow, magenta, green), applied in
 * STAGE_ORDER order - the same six hues `STAGE_COLORS` (below, for
 * className-based UI) and the dashboard funnel (`dashboard-charts.tsx`, for
 * SVG `fill`, which needs plain hex rather than a Tailwind class) share.
 * Validated via `scripts/validate_palette.js` against this project's chart
 * surface in both light and dark mode before use. Kept in sync with
 * `STAGE_COLORS` below by hand - the two can't be derived from each other
 * because Tailwind v4's class scanner needs each `bg-[...]`/`text-[...]`/
 * `border-[...]` utility to appear as a literal string in source, not
 * assembled at runtime.
 */
export const STAGE_HEX: Record<PipelineStage, { light: string; dark: string }> =
  {
    RECHERCHIERT: { light: "#2a78d6", dark: "#3987e5" }, // blue
    ANGEFRAGT: { light: "#eb6834", dark: "#d95926" }, // orange
    VERNETZT: { light: "#1baf7a", dark: "#199e70" }, // aqua
    VIDEO_RAUS: { light: "#eda100", dark: "#c98500" }, // yellow
    IM_GESPRAECH: { light: "#e87ba4", dark: "#d55181" }, // magenta
    ANGEBOT: { light: "#008300", dark: "#008300" }, // green
  };

/**
 * One color per PipelineStage, using the same six hex values as
 * `STAGE_HEX` above. `Record<PipelineStage, ...>` makes a missing stage a
 * compile error, so no runtime completeness test is needed.
 */
export const STAGE_COLORS: Record<
  PipelineStage,
  { text: string; bg: string; border: string }
> = {
  RECHERCHIERT: {
    text: "text-[#2a78d6] dark:text-[#3987e5]",
    bg: "bg-[#2a78d6]/10 dark:bg-[#3987e5]/15",
    border: "border-[#2a78d6]/40 dark:border-[#3987e5]/50",
  },
  ANGEFRAGT: {
    text: "text-[#eb6834] dark:text-[#d95926]",
    bg: "bg-[#eb6834]/10 dark:bg-[#d95926]/15",
    border: "border-[#eb6834]/40 dark:border-[#d95926]/50",
  },
  VERNETZT: {
    text: "text-[#1baf7a] dark:text-[#199e70]",
    bg: "bg-[#1baf7a]/10 dark:bg-[#199e70]/15",
    border: "border-[#1baf7a]/40 dark:border-[#199e70]/50",
  },
  VIDEO_RAUS: {
    text: "text-[#eda100] dark:text-[#c98500]",
    bg: "bg-[#eda100]/10 dark:bg-[#c98500]/15",
    border: "border-[#eda100]/40 dark:border-[#c98500]/50",
  },
  IM_GESPRAECH: {
    text: "text-[#e87ba4] dark:text-[#d55181]",
    bg: "bg-[#e87ba4]/10 dark:bg-[#d55181]/15",
    border: "border-[#e87ba4]/40 dark:border-[#d55181]/50",
  },
  ANGEBOT: {
    text: "text-[#008300] dark:text-[#008300]",
    bg: "bg-[#008300]/10 dark:bg-[#008300]/15",
    border: "border-[#008300]/40 dark:border-[#008300]/50",
  },
};
