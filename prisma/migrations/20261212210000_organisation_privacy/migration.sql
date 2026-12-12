ALTER TABLE "Organisation"
  ADD COLUMN "deletionRequestedAt" TIMESTAMP(3),
  ADD COLUMN "purgeStartedAt" TIMESTAMP(3),
  ADD COLUMN "retentionHold" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "Organisation_deletionRequestedAt_idx" ON "Organisation"("deletionRequestedAt");
