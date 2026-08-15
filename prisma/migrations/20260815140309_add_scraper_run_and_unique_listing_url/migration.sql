-- CreateEnum
CREATE TYPE "ScraperRunStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');

-- CreateTable
CREATE TABLE "ScraperRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "searchParams" JSONB NOT NULL,
    "vacanciesFoundCount" INTEGER NOT NULL DEFAULT 0,
    "companiesCreatedCount" INTEGER NOT NULL DEFAULT 0,
    "autoExcludedCount" INTEGER NOT NULL DEFAULT 0,
    "duplicatesSkippedCount" INTEGER NOT NULL DEFAULT 0,
    "warnings" JSONB,
    "status" "ScraperRunStatus" NOT NULL,
    "errorMessage" TEXT,

    CONSTRAINT "ScraperRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vacancy_listingUrl_key" ON "Vacancy"("listingUrl");
