import { STAGE_HEX } from "@/lib/pipeline-stage";

const CHART_INK = "#0b0b0b";
const CHART_MUTED_INK = "#52514e";
const CHART_TRACK = "#e1e0d9";
/** Sequential blue, slot 1 - one hue, magnitude only (dataviz skill §Color). */
const SEQUENTIAL_BLUE = "#2a78d6";

type FunnelStage = {
  label: string;
  count: number;
  color: string;
};

/**
 * Kontakte -> Annahmen -> Views -> Antworten -> Termine (FR-010, spec
 * Acceptance #1) as five horizontal bars, width scaled to `count /
 * kontakte`, each bar direct-labeled with its stage name and count (no
 * legend needed - identity is never color-alone since every bar already
 * carries its own text label). Same four `STAGE_COLORS` hues the pipeline
 * board uses for those stages, plus one more for Kontakte itself - the
 * fixed categorical order (blue, orange, aqua, yellow, magenta, green),
 * never re-derived per render (research.md §6).
 */
export function FunnelChart({
  kontakte,
  annahmen,
  views,
  antworten,
  termine,
}: {
  kontakte: number;
  annahmen: number;
  views: number;
  antworten: number;
  termine: number;
}) {
  const stages: FunnelStage[] = [
    { label: "Kontakte", count: kontakte, color: STAGE_HEX.RECHERCHIERT.light },
    { label: "Annahmen", count: annahmen, color: STAGE_HEX.ANGEFRAGT.light },
    { label: "Views", count: views, color: STAGE_HEX.VERNETZT.light },
    { label: "Antworten", count: antworten, color: STAGE_HEX.VIDEO_RAUS.light },
    { label: "Termine", count: termine, color: STAGE_HEX.IM_GESPRAECH.light },
  ];

  const max = Math.max(kontakte, 1);
  const width = 480;
  const barHeight = 28;
  const gap = 12;
  const height = stages.length * barHeight + (stages.length - 1) * gap;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="img"
      aria-label="Trichter: Kontakte, Annahmen, Views, Antworten, Termine"
    >
      {stages.map((stage, i) => {
        const y = i * (barHeight + gap);
        const barWidth = Math.max((stage.count / max) * width, stage.count > 0 ? 4 : 0);

        return (
          <g key={stage.label}>
            <rect
              x={0}
              y={y}
              width={width}
              height={barHeight}
              rx={4}
              fill={CHART_TRACK}
            />
            <rect
              x={0}
              y={y}
              width={barWidth}
              height={barHeight}
              rx={4}
              fill={stage.color}
            />
            <text
              x={8}
              y={y + barHeight / 2}
              dominantBaseline="middle"
              fontSize={13}
              fill={CHART_INK}
              fontWeight={500}
            >
              {stage.label} ({stage.count})
            </text>
          </g>
        );
      })}
    </svg>
  );
}

type Ratio = {
  label: string;
  value: number;
};

/**
 * The four ratios (Annahmequote/View Rate/Antwortquote Video/Terminquote,
 * FR-010, spec Acceptance #2) as four aligned horizontal progress meters on
 * one shared 0-100% scale - small multiples for direct visual comparison.
 * Single sequential hue (blue) fill against a muted track, direct-labeled
 * with the percentage - no categorical meaning to encode, every meter
 * measures "how far toward 100%" (research.md §6).
 */
export function RatioMeters({
  annahmequote,
  viewRate,
  antwortquoteVideo,
  terminquote,
}: {
  annahmequote: number;
  viewRate: number;
  antwortquoteVideo: number;
  terminquote: number;
}) {
  const ratios: Ratio[] = [
    { label: "Annahmequote", value: annahmequote },
    { label: "View Rate", value: viewRate },
    { label: "Antwortquote Video", value: antwortquoteVideo },
    { label: "Terminquote", value: terminquote },
  ];

  const width = 480;
  const meterHeight = 14;
  const rowHeight = 36;
  const height = ratios.length * rowHeight;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="img"
      aria-label="Quoten: Annahmequote, View Rate, Antwortquote Video, Terminquote"
    >
      {ratios.map((ratio, i) => {
        const y = i * rowHeight;
        const pct = Math.max(0, Math.min(1, ratio.value));
        const barWidth = Math.max(pct * width, pct > 0 ? 4 : 0);

        return (
          <g key={ratio.label}>
            <text x={0} y={y + 10} fontSize={12} fill={CHART_MUTED_INK}>
              {ratio.label}
            </text>
            <rect
              x={0}
              y={y + 16}
              width={width}
              height={meterHeight}
              rx={meterHeight / 2}
              fill={CHART_TRACK}
            />
            <rect
              x={0}
              y={y + 16}
              width={barWidth}
              height={meterHeight}
              rx={meterHeight / 2}
              fill={SEQUENTIAL_BLUE}
            />
            <text
              x={width}
              y={y + 10}
              textAnchor="end"
              fontSize={12}
              fontWeight={600}
              fill={CHART_INK}
            >
              {`${(ratio.value * 100).toFixed(0)}%`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
