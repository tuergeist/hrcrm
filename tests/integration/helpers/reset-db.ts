import { prisma } from "../../../src/server/db/client";

/**
 * Truncates the given tables (by their Prisma model names, which map 1:1 to
 * Postgres table names here - no @@map is used in schema.prisma) against the
 * hrcrm_test database. Call from each integration test file's afterEach with
 * exactly the tables that file wrote to (research.md §2: per-test-file
 * truncation, not transactional rollback).
 */
export async function resetDb(...tableNames: string[]): Promise<void> {
  if (tableNames.length === 0) return;
  const quoted = tableNames.map((name) => `"${name}"`).join(", ");
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`,
  );
}
