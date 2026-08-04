DROP INDEX IF EXISTS "generation_jobs_status_updatedAt_idx";
ALTER TABLE "generation_jobs" DROP COLUMN IF EXISTS "error";
