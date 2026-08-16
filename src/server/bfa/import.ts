import { Client as PgClient } from "pg";
import type { CompanySource } from "../../generated/prisma/enums";
import type { CompanyModel } from "../../generated/prisma/models/Company";
import type { VacancyModel } from "../../generated/prisma/models/Vacancy";
import { startOutreachSequence } from "../db/outreach-sequence";
import { prisma } from "../db/client";

const UNKNOWN_LOCATION_PLACEHOLDER = "unbekannt";

// Fixed application key for the run-serializing advisory lock (research.md
// §9). Arbitrary but stable - do not change without coordinating a deploy
// (a mismatched key would make old/new worker versions fail to see each
// other's lock during a rollout).
const RUN_LOCK_KEY = 918273645;

// Advisory locks are Postgres session (connection) scoped, so acquire/
// release must run on the same physical connection - the shared `prisma`
// client's pool would not guarantee that. A dedicated pg.Client is opened
// on acquire and held until release.
let lockConnection: PgClient | null = null;

/**
 * Wraps pg_try_advisory_lock on a dedicated connection (research.md §9).
 * Returns false if another run already holds it.
 */
export async function acquireRunLock(): Promise<boolean> {
  const connection = new PgClient({ connectionString: process.env.DATABASE_URL });
  await connection.connect();

  const result = await connection.query<{ locked: boolean }>(
    "SELECT pg_try_advisory_lock($1) AS locked",
    [RUN_LOCK_KEY],
  );
  const locked = result.rows[0]?.locked === true;

  if (!locked) {
    await connection.end();
    return false;
  }

  lockConnection = connection;
  return true;
}

/**
 * Releases the lock held by acquireRunLock, if any. A no-op release (no
 * prior successful acquire) is harmless.
 */
export async function releaseRunLock(): Promise<void> {
  if (!lockConnection) return;

  const connection = lockConnection;
  lockConnection = null;
  try {
    await connection.query("SELECT pg_advisory_unlock($1)", [RUN_LOCK_KEY]);
  } finally {
    await connection.end();
  }
}

/**
 * Non-blocking probe for "is a run currently active" (specs/005 FR-002/
 * FR-004): acquires RUN_LOCK_KEY on a dedicated connection and immediately
 * releases it if acquired, so it never holds the lock itself. Returns true
 * when another session already holds it (a real worker run in progress).
 * Ground truth in preference to ScraperRun.status alone, which a crashed
 * process can leave stuck at RUNNING forever.
 */
export async function isRunActive(): Promise<boolean> {
  const connection = new PgClient({ connectionString: process.env.DATABASE_URL });
  await connection.connect();
  try {
    const result = await connection.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [RUN_LOCK_KEY],
    );
    const acquired = result.rows[0]?.locked === true;
    if (acquired) {
      await connection.query("SELECT pg_advisory_unlock($1)", [RUN_LOCK_KEY]);
    }
    return !acquired;
  } finally {
    await connection.end();
  }
}

export type FindOrCreateCompanyInput = {
  name: string;
  location: string;
  source: CompanySource;
};

export type FindOrCreateCompanyResult = {
  company: CompanyModel;
  wasCreated: boolean;
};

/**
 * Resolves an incoming employer to a Company row: a case-insensitive,
 * whitespace-normalized name+location match against an existing row
 * (research.md §7) - whether that row came from a prior scraper run or was
 * entered manually - wins; otherwise creates one
 * (contracts/scraper-service-layer.md). On creation only, also opens the
 * company's initial OutreachSequence at RECHERCHIERT via
 * startOutreachSequence - this is what makes Story 1's stated outcome
 * ("Status 'Recherchiert'") actually true. The found-existing path leaves
 * the sequence untouched.
 */
export async function findOrCreateCompany(
  input: FindOrCreateCompanyInput,
): Promise<FindOrCreateCompanyResult> {
  const location = input.location.trim() || UNKNOWN_LOCATION_PLACEHOLDER;
  const normalizedName = input.name.trim();

  const existing = await prisma.company.findFirst({
    where: {
      name: { equals: normalizedName, mode: "insensitive" },
      location: { equals: location, mode: "insensitive" },
    },
  });
  if (existing) {
    return { company: existing, wasCreated: false };
  }

  const company = await prisma.company.create({
    data: {
      name: input.name,
      location,
      source: input.source,
    },
  });

  await startOutreachSequence(company.id);

  return { company, wasCreated: true };
}

export type ImportVacancyIfNewInput = {
  companyId: string;
  title: string;
  onlineSince: Date | null;
  listingUrl: string;
};

export type ImportVacancyIfNewResult = {
  vacancy: VacancyModel | null;
  wasCreated: boolean;
};

/**
 * Creates a Vacancy for the given company when no existing row has the same
 * listingUrl (contracts/scraper-service-layer.md). onlineSince=null (source
 * date unknown, Story 1 Acceptance #2) is written as fetch-time now(). On a
 * listingUrl unique-constraint violation (research.md §8 - defense in depth
 * alongside the advisory lock for the concurrent-run race), catches it,
 * re-reads the existing row, and returns it instead of throwing.
 */
export async function importVacancyIfNew(
  input: ImportVacancyIfNewInput,
): Promise<ImportVacancyIfNewResult> {
  try {
    const vacancy = await prisma.vacancy.create({
      data: {
        companyId: input.companyId,
        title: input.title,
        onlineSince: input.onlineSince ?? new Date(),
        listingUrl: input.listingUrl,
      },
    });

    return { vacancy, wasCreated: true };
  } catch (err) {
    if (!isUniqueConstraintViolation(err)) {
      throw err;
    }

    const existing = await prisma.vacancy.findUnique({
      where: { listingUrl: input.listingUrl },
    });
    return { vacancy: existing, wasCreated: false };
  }
}

function isUniqueConstraintViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}
