-- ROLLBACK for 20260803180000_user_status
DROP INDEX IF EXISTS "users_status_idx";
ALTER TABLE "users" DROP COLUMN IF EXISTS "status";
