import { prisma } from "./client";

const LOW_SAMPLE_SIZE_THRESHOLD = 60;

/** Result of {@link getDashboardMetrics} (FR-014, FR-015, research.md §8). */
export type DashboardMetrics = {
  kontakte: number;
  annahmen: number;
  views: number;
  antworten: number;
  termine: number;
  annahmequote: number;
  viewRate: number;
  antwortquoteVideo: number;
  terminquote: number;
  lowSampleSize: boolean;
};

function ratio(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

/**
 * Computes the KPI dashboard's counts and ratios for `[from, to]`
 * (FR-014): Kontakte/Annahmen/Views/Antworten/Termine, the four ratios
 * derived from them, and the <60-Kontakte low-sample-size hint (FR-015).
 * Field mapping per research.md §8 - "Views" is attributed to its video's
 * send-cohort, not to when the view happened (the schema doesn't record a
 * separate view timestamp).
 */
export async function getDashboardMetrics(
  from: Date,
  to: Date,
): Promise<DashboardMetrics> {
  const range = { gte: from, lte: to };

  const [
    kontakte,
    annahmen,
    videosSentInRange,
    viewsOfVideosSentInRange,
    antworten,
    termine,
  ] = await Promise.all([
    prisma.connectionRequest.count({ where: { requestedAt: range } }),
    prisma.connectionRequest.count({
      where: { acceptedAt: range },
    }),
    prisma.videoEvent.count({ where: { sentAt: range } }),
    prisma.videoEvent.count({ where: { sentAt: range, viewed: true } }),
    prisma.outreachSequence.count({ where: { respondedAt: range } }),
    prisma.outreachSequence.count({
      where: { appointmentScheduledAt: range },
    }),
  ]);

  const views = viewsOfVideosSentInRange;

  return {
    kontakte,
    annahmen,
    views,
    antworten,
    termine,
    annahmequote: ratio(annahmen, kontakte),
    viewRate: ratio(views, videosSentInRange),
    antwortquoteVideo: ratio(antworten, views),
    terminquote: ratio(termine, antworten),
    lowSampleSize: kontakte < LOW_SAMPLE_SIZE_THRESHOLD,
  };
}
