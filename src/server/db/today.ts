import { getDueFollowUps, type DueFollowUp } from "./follow-up";
import { prisma } from "./client";

/** One row of {@link getTodayOverview}'s pendingConnectionRequests. */
export type PendingConnectionRequest = {
  sequenceId: string;
  companyId: string;
  companyName: string;
  location: string;
  activeContactName: string | null;
  waitingSince: Date;
};

/** One row of {@link getTodayOverview}'s pendingVideos. */
export type PendingVideo = {
  sequenceId: string;
  companyId: string;
  companyName: string;
  location: string;
  activeContactName: string | null;
  acceptedAt: Date;
};

/** One row of {@link getTodayOverview}'s unqualifiedCompanies. */
export type UnqualifiedCompany = {
  companyId: string;
  companyName: string;
  location: string;
  earliestVacancyOnlineSince: Date | null;
};

/** Result of {@link getTodayOverview} (research.md §2, data-model.md). */
export type TodayOverview = {
  dueFollowUps: DueFollowUp[];
  pendingConnectionRequests: PendingConnectionRequest[];
  pendingVideos: PendingVideo[];
  unqualifiedCompanies: UnqualifiedCompany[];
};

/**
 * Aggregates the "what's due" queue backing `/today` (FR-001-FR-003,
 * FR-011, FR-012): four independent, indexed queries run in one
 * `Promise.all` (research.md §2, same pattern `getDashboardMetrics` uses).
 * FR-011 (a company appearing in more than one category at once) falls out
 * for free - each category is its own query, so no special-casing is
 * needed.
 */
export async function getTodayOverview(onDate: Date): Promise<TodayOverview> {
  const [
    dueFollowUps,
    pendingConnectionRequestSequences,
    pendingVideoSequences,
    unqualifiedSequences,
  ] = await Promise.all([
    getDueFollowUps(onDate),
    prisma.outreachSequence.findMany({
      where: {
        isActive: true,
        currentStage: "RECHERCHIERT",
        company: { qualified: true },
        connectionRequest: null,
      },
      include: {
        company: {
          include: { contacts: { where: { isActive: true }, take: 1 } },
        },
      },
      orderBy: { startedAt: "asc" },
    }),
    prisma.outreachSequence.findMany({
      where: {
        isActive: true,
        currentStage: "VERNETZT",
        videoEvent: null,
        // A company reaching VERNETZT is normally already qualified=true,
        // but qualification can be edited at any stage - excluding false
        // here (not: false would also drop qualified=null, which can't
        // actually occur this late, but the explicit OR keeps this query
        // correct regardless) keeps this list consistent with the pipeline
        // board, which already hides disqualified companies everywhere.
        company: { OR: [{ qualified: true }, { qualified: null }] },
      },
      include: {
        company: {
          include: { contacts: { where: { isActive: true }, take: 1 } },
        },
        connectionRequest: true,
      },
      orderBy: { connectionRequest: { acceptedAt: "asc" } },
    }),
    prisma.outreachSequence.findMany({
      where: {
        isActive: true,
        currentStage: "RECHERCHIERT",
        company: { qualified: null },
      },
      include: {
        company: {
          include: { vacancies: { orderBy: { onlineSince: "asc" }, take: 1 } },
        },
      },
    }),
  ]);

  const pendingConnectionRequests: PendingConnectionRequest[] =
    pendingConnectionRequestSequences.map((sequence) => ({
      sequenceId: sequence.id,
      companyId: sequence.companyId,
      companyName: sequence.company.name,
      location: sequence.company.location,
      activeContactName: sequence.company.contacts[0]?.name ?? null,
      waitingSince: sequence.startedAt,
    }));

  const pendingVideos: PendingVideo[] = pendingVideoSequences.map(
    (sequence) => ({
      sequenceId: sequence.id,
      companyId: sequence.companyId,
      companyName: sequence.company.name,
      location: sequence.company.location,
      activeContactName: sequence.company.contacts[0]?.name ?? null,
      // currentStage=VERNETZT is only reachable via
      // recordConnectionRequestAccepted, which always sets acceptedAt
      // first - but fall back to startedAt defensively rather than crash
      // the whole /today page on a row that violates that invariant (e.g.
      // hand-edited data).
      acceptedAt:
        sequence.connectionRequest?.acceptedAt ?? sequence.startedAt,
    }),
  );

  const unqualifiedCompanies: UnqualifiedCompany[] = unqualifiedSequences
    .map((sequence) => ({
      companyId: sequence.companyId,
      companyName: sequence.company.name,
      location: sequence.company.location,
      earliestVacancyOnlineSince:
        sequence.company.vacancies[0]?.onlineSince ?? null,
    }))
    .sort((a, b) => {
      if (a.earliestVacancyOnlineSince === null) return 1;
      if (b.earliestVacancyOnlineSince === null) return -1;
      return (
        a.earliestVacancyOnlineSince.getTime() -
        b.earliestVacancyOnlineSince.getTime()
      );
    });

  return {
    dueFollowUps,
    pendingConnectionRequests,
    pendingVideos,
    unqualifiedCompanies,
  };
}
