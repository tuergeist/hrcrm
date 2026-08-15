-- CreateEnum
CREATE TYPE "ExclusionReason" AS ENUM ('EIGENES_RECRUITING', 'KONZERN', 'VERMITTLER_BEAUFTRAGT', 'FUENF_PLUS_VAKANZEN', 'SONSTIGES');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "exclusionReason" "ExclusionReason",
ADD COLUMN     "exclusionReasonNote" TEXT,
ADD COLUMN     "qualified" BOOLEAN;

-- CreateTable
CREATE TABLE "Contact" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "linkedinUrl" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "isManagingDirector" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex
-- Exactly one active contact per company (research.md §6/§10) - Prisma's
-- schema DSL has no native partial-index syntax, so this is hand-added.
CREATE UNIQUE INDEX "Contact_companyId_active_key" ON "Contact"("companyId") WHERE "isActive";
