CREATE TABLE IF NOT EXISTS "notifications" (
  "id"         TEXT PRIMARY KEY,
  "user_id"    TEXT NOT NULL,
  "org_id"     TEXT,
  -- Null for anything not scoped to one workspace, such as an organization
  -- level invitation.
  "tenant_id"  TEXT,
  "type"       TEXT NOT NULL,
  "title"      TEXT NOT NULL,
  "body"       TEXT,
  "link"       TEXT,
  "read_at"    TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- The unread badge polls, so this has to serve "unread for this user, newest
-- first" without touching the rest of the table.
CREATE INDEX IF NOT EXISTS "notifications_user_id_read_at_created_at_idx"
  ON "notifications" ("user_id", "read_at", "created_at");
