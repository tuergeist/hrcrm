-- CreateEnum
CREATE TYPE "ClosureResult" AS ENUM ('TERMIN', 'ABSAGE', 'KEINE_REAKTION');

-- CreateTable
CREATE TABLE "Closure" (
    "id" TEXT NOT NULL,
    "sequenceId" TEXT NOT NULL,
    "result" "ClosureResult" NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL,
    "followUpDate" TIMESTAMP(3),
    "deletionDate" TIMESTAMP(3),

    CONSTRAINT "Closure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Closure_sequenceId_key" ON "Closure"("sequenceId");

-- AddForeignKey
ALTER TABLE "Closure" ADD CONSTRAINT "Closure_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "OutreachSequence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
