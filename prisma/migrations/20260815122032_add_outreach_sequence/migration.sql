-- CreateEnum
CREATE TYPE "PipelineStage" AS ENUM ('RECHERCHIERT', 'ANGEFRAGT', 'VERNETZT', 'VIDEO_RAUS', 'IM_GESPRAECH', 'ANGEBOT');

-- CreateEnum
CREATE TYPE "Channel" AS ENUM ('LINKEDIN', 'EMAIL');

-- CreateEnum
CREATE TYPE "FollowUpNumber" AS ENUM ('FU1', 'FU2');

-- CreateTable
CREATE TABLE "OutreachSequence" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "currentStage" "PipelineStage" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "respondedAt" TIMESTAMP(3),
    "respondedVia" "Channel",
    "appointmentScheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineStageChange" (
    "id" TEXT NOT NULL,
    "sequenceId" TEXT NOT NULL,
    "stage" "PipelineStage" NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PipelineStageChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConnectionRequest" (
    "id" TEXT NOT NULL,
    "sequenceId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "channel" "Channel" NOT NULL DEFAULT 'LINKEDIN',

    CONSTRAINT "ConnectionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoEvent" (
    "id" TEXT NOT NULL,
    "sequenceId" TEXT NOT NULL,
    "hook" TEXT NOT NULL,
    "loomUrl" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "channel" "Channel" NOT NULL,
    "viewed" BOOLEAN NOT NULL DEFAULT false,
    "viewDurationSeconds" INTEGER,

    CONSTRAINT "VideoEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FollowUp" (
    "id" TEXT NOT NULL,
    "sequenceId" TEXT NOT NULL,
    "followUpNumber" "FollowUpNumber" NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "channel" "Channel" NOT NULL,

    CONSTRAINT "FollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OutreachSequence_companyId_sequenceNumber_key" ON "OutreachSequence"("companyId", "sequenceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ConnectionRequest_sequenceId_key" ON "ConnectionRequest"("sequenceId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoEvent_sequenceId_key" ON "VideoEvent"("sequenceId");

-- CreateIndex
CREATE UNIQUE INDEX "FollowUp_sequenceId_followUpNumber_key" ON "FollowUp"("sequenceId", "followUpNumber");

-- AddForeignKey
ALTER TABLE "OutreachSequence" ADD CONSTRAINT "OutreachSequence_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineStageChange" ADD CONSTRAINT "PipelineStageChange_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "OutreachSequence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConnectionRequest" ADD CONSTRAINT "ConnectionRequest_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "OutreachSequence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoEvent" ADD CONSTRAINT "VideoEvent_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "OutreachSequence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "OutreachSequence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex
-- Exactly one active sequence per company (research.md §6) - Prisma's
-- schema DSL has no native partial-index syntax, so this is hand-added.
CREATE UNIQUE INDEX "OutreachSequence_companyId_active_key" ON "OutreachSequence"("companyId") WHERE "isActive";
