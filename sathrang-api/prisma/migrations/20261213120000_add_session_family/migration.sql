-- AlterTable
-- Sessions that already exist (none, before this migration) each become a family of their own.
ALTER TABLE "Session" ADD COLUMN "familyId" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "Session" ALTER COLUMN "familyId" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "Session_familyId_idx" ON "Session"("familyId");
