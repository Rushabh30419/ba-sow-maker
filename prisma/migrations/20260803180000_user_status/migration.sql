-- Account state, so an account can be suspended without deleting it.
--
-- Checked by getSession on the same read that already loads token_version, so
-- suspension takes effect on the next request at no extra query cost. Existing
-- rows default to ACTIVE, which is what they already were.
ALTER TABLE "users" ADD COLUMN "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE';
CREATE INDEX "users_status_idx" ON "users"("status");
