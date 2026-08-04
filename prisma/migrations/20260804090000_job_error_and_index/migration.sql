-- A whole-run failure previously had nowhere to be recorded: only individual
-- steps carried an error, so a run that died before its first step reported
-- "failed" with no reason anywhere.
ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "error" TEXT;

-- Job state is now read from the database rather than a process-local map. The
-- sweep that fails runs which have gone quiet filters on status and last
-- progress; the per-project lookup is already served by generation_jobs_projectId_idx.
CREATE INDEX IF NOT EXISTS "generation_jobs_status_updatedAt_idx"
  ON "generation_jobs" ("status", "updatedAt");
