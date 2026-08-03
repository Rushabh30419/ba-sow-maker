-- ROLLBACK for 20260803140000_session_revocation
ALTER TABLE "users" DROP COLUMN IF EXISTS "token_version";
ALTER TABLE "users" DROP COLUMN IF EXISTS "last_login_at";
