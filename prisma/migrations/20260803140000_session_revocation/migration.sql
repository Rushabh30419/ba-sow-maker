-- Session revocation support.
--
-- token_version is carried in every issued session JWT. Bumping it rejects all
-- of that user's existing sessions at once, which is what a password change and
-- a "sign out everywhere" need. Existing rows default to 0, so sessions issued
-- before this migration keep working: they carry no version and are treated as
-- version 0.
ALTER TABLE "users" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN "last_login_at" TIMESTAMP(3);
