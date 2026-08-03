-- ─────────────────────────────────────────────────────────────────────────────
--  Multi-tenancy: Organization > Tenant > data
--
--  Introduces the two-layer tenancy model and scopes every owned table to it.
--
--  This migration is written by hand rather than generated, because the scoping
--  columns are NOT NULL on a populated database. The order matters:
--
--    1. create the tenancy tables
--    2. add the scoping columns as NULLABLE
--    3. backfill them
--    4. only then apply NOT NULL and the foreign keys
--
--  BACKFILL POLICY: every pre-existing user is given their OWN personal
--  organization containing a single "Default" tenant, and all of their data is
--  moved into it. Users are NOT merged into one shared organization, because
--  that would make every user's projects visible to every other user the moment
--  tenant-scoped queries land. Isolation after this migration is byte for byte
--  what it was before it.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Enums ─────────────────────────────────────────────────────────────────
CREATE TYPE "OrgRole" AS ENUM ('OWNER', 'ADMIN', 'BILLING', 'MEMBER', 'GUEST');
CREATE TYPE "TenantRole" AS ENUM ('ADMIN', 'MANAGER', 'CONTRIBUTOR', 'VIEWER');
CREATE TYPE "EntityStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'ARCHIVED');
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'INVITED', 'SUSPENDED');

-- ── 2. Tenancy tables ────────────────────────────────────────────────────────
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'free',
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "personal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tenants" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organization_memberships" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "OrgRole" NOT NULL DEFAULT 'MEMBER',
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "invited_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tenant_memberships" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "TenantRole" NOT NULL DEFAULT 'CONTRIBUTOR',
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "invited_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "org_id" TEXT,
    "tenant_id" TEXT,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "target_type" TEXT,
    "target_id" TEXT,
    "metadata" JSONB,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
CREATE INDEX "organizations_status_idx" ON "organizations"("status");
CREATE INDEX "tenants_org_id_idx" ON "tenants"("org_id");
CREATE UNIQUE INDEX "tenants_org_id_slug_key" ON "tenants"("org_id", "slug");
CREATE INDEX "organization_memberships_user_id_idx" ON "organization_memberships"("user_id");
CREATE INDEX "organization_memberships_org_id_role_idx" ON "organization_memberships"("org_id", "role");
CREATE UNIQUE INDEX "organization_memberships_org_id_user_id_key" ON "organization_memberships"("org_id", "user_id");
CREATE INDEX "tenant_memberships_user_id_idx" ON "tenant_memberships"("user_id");
CREATE INDEX "tenant_memberships_tenant_id_role_idx" ON "tenant_memberships"("tenant_id", "role");
CREATE UNIQUE INDEX "tenant_memberships_tenant_id_user_id_key" ON "tenant_memberships"("tenant_id", "user_id");
CREATE INDEX "audit_logs_org_id_created_at_idx" ON "audit_logs"("org_id", "created_at");
CREATE INDEX "audit_logs_tenant_id_created_at_idx" ON "audit_logs"("tenant_id", "created_at");
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at");
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");

ALTER TABLE "tenants" ADD CONSTRAINT "tenants_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey"
    FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── 3. Scoping columns, nullable for now ─────────────────────────────────────
ALTER TABLE "projects"         ADD COLUMN "org_id" TEXT, ADD COLUMN "tenant_id" TEXT;
ALTER TABLE "documents"        ADD COLUMN "org_id" TEXT, ADD COLUMN "tenant_id" TEXT;
ALTER TABLE "chat_contexts"    ADD COLUMN "org_id" TEXT, ADD COLUMN "tenant_id" TEXT;
ALTER TABLE "generation_jobs"  ADD COLUMN "org_id" TEXT, ADD COLUMN "tenant_id" TEXT;
ALTER TABLE "generation_usage" ADD COLUMN "org_id" TEXT, ADD COLUMN "tenant_id" TEXT;
ALTER TABLE "document_chunks"  ADD COLUMN "tenant_id" TEXT;

-- ── 4. Backfill ──────────────────────────────────────────────────────────────
-- One personal organization + one "Default" tenant per existing user.
DO $$
DECLARE
    u          RECORD;
    v_org_id     TEXT;
    v_tenant_id  TEXT;
    base_slug  TEXT;
    final_slug TEXT;
BEGIN
    FOR u IN SELECT "id", "email", "name" FROM "users" ORDER BY "created_at" LOOP
        -- Slug from the email local part; fall back to a stable id fragment.
        base_slug := regexp_replace(lower(split_part(u."email", '@', 1)), '[^a-z0-9]+', '-', 'g');
        base_slug := trim(both '-' from base_slug);
        IF base_slug = '' OR base_slug IS NULL THEN
            base_slug := 'workspace';
        END IF;
        base_slug := left(base_slug, 40);

        final_slug := base_slug;
        IF EXISTS (SELECT 1 FROM "organizations" WHERE "slug" = final_slug) THEN
            final_slug := base_slug || '-' || left(replace(u."id", '-', ''), 8);
        END IF;

        v_org_id := gen_random_uuid()::text;
        v_tenant_id := gen_random_uuid()::text;

        INSERT INTO "organizations" ("id", "name", "slug", "plan", "status", "personal", "created_at", "updated_at")
        VALUES (
            v_org_id,
            COALESCE(NULLIF(trim(u."name"), ''), split_part(u."email", '@', 1)) || '''s Organization',
            final_slug,
            'free',
            'ACTIVE',
            true,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP
        );

        INSERT INTO "tenants" ("id", "org_id", "name", "slug", "status", "created_at", "updated_at")
        VALUES (v_tenant_id, v_org_id, 'Default', 'default', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

        INSERT INTO "organization_memberships" ("id", "org_id", "user_id", "role", "status", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, v_org_id, u."id", 'OWNER', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

        INSERT INTO "tenant_memberships" ("id", "tenant_id", "user_id", "role", "status", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, v_tenant_id, u."id", 'ADMIN', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

        -- Projects follow their creator.
        UPDATE "projects" SET "org_id" = v_org_id, "tenant_id" = v_tenant_id WHERE "user_id" = u."id";
    END LOOP;
END $$;

-- Everything else follows its parent project, so a row can never land in a
-- different tenant from the project it belongs to.
UPDATE "documents" d
   SET "org_id" = p."org_id", "tenant_id" = p."tenant_id"
  FROM "projects" p
 WHERE d."project_id" = p."id";

UPDATE "chat_contexts" c
   SET "org_id" = p."org_id", "tenant_id" = p."tenant_id"
  FROM "projects" p
 WHERE c."project_id" = p."id";

UPDATE "generation_jobs" j
   SET "org_id" = p."org_id", "tenant_id" = p."tenant_id"
  FROM "projects" p
 WHERE j."projectId" = p."id";

UPDATE "document_chunks" ch
   SET "tenant_id" = d."tenant_id"
  FROM "documents" d
 WHERE ch."document_id" = d."id";

-- Usage rows carry a nullable project_id (embedding and search calls have no
-- project), so they fall back to the acting user's personal tenant.
UPDATE "generation_usage" g
   SET "org_id" = p."org_id", "tenant_id" = p."tenant_id"
  FROM "projects" p
 WHERE g."project_id" = p."id";

UPDATE "generation_usage" g
   SET "org_id" = t."org_id", "tenant_id" = t."id"
  FROM "tenant_memberships" tm
  JOIN "tenants" t ON t."id" = tm."tenant_id"
 WHERE g."tenant_id" IS NULL
   AND tm."user_id" = g."user_id";

-- Orphans would block the NOT NULL below. There should be none: every table
-- above is reachable from a project or a user, both of which are now scoped.
DO $$
DECLARE
    orphans INT;
BEGIN
    SELECT
        (SELECT count(*) FROM "projects"         WHERE "tenant_id" IS NULL)
      + (SELECT count(*) FROM "documents"        WHERE "tenant_id" IS NULL)
      + (SELECT count(*) FROM "chat_contexts"    WHERE "tenant_id" IS NULL)
      + (SELECT count(*) FROM "generation_jobs"  WHERE "tenant_id" IS NULL)
      + (SELECT count(*) FROM "generation_usage" WHERE "tenant_id" IS NULL)
      + (SELECT count(*) FROM "document_chunks"  WHERE "tenant_id" IS NULL)
    INTO orphans;

    IF orphans > 0 THEN
        RAISE EXCEPTION
            'Multi-tenancy backfill left % row(s) unscoped. Migration aborted; no data was changed.',
            orphans;
    END IF;
END $$;

-- ── 5. Enforce NOT NULL ──────────────────────────────────────────────────────
ALTER TABLE "projects"         ALTER COLUMN "org_id" SET NOT NULL, ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "documents"        ALTER COLUMN "org_id" SET NOT NULL, ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "chat_contexts"    ALTER COLUMN "org_id" SET NOT NULL, ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "generation_jobs"  ALTER COLUMN "org_id" SET NOT NULL, ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "generation_usage" ALTER COLUMN "org_id" SET NOT NULL, ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "document_chunks"  ALTER COLUMN "tenant_id" SET NOT NULL;

-- ── 6. Scoped foreign keys and indexes ───────────────────────────────────────
ALTER TABLE "projects" ADD CONSTRAINT "projects_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "documents" ADD CONSTRAINT "documents_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "documents" ADD CONSTRAINT "documents_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_contexts" ADD CONSTRAINT "chat_contexts_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_contexts" ADD CONSTRAINT "chat_contexts_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generation_jobs" ADD CONSTRAINT "generation_jobs_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generation_jobs" ADD CONSTRAINT "generation_jobs_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generation_usage" ADD CONSTRAINT "generation_usage_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generation_usage" ADD CONSTRAINT "generation_usage_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "projects_tenant_id_updated_at_idx" ON "projects"("tenant_id", "updated_at");
CREATE INDEX "projects_org_id_idx" ON "projects"("org_id");
CREATE INDEX "documents_tenant_id_created_at_idx" ON "documents"("tenant_id", "created_at");
CREATE INDEX "chat_contexts_tenant_id_idx" ON "chat_contexts"("tenant_id");
CREATE INDEX "document_chunks_tenant_id_idx" ON "document_chunks"("tenant_id");
CREATE INDEX "generation_jobs_tenant_id_createdAt_idx" ON "generation_jobs"("tenant_id", "createdAt");
CREATE INDEX "generation_jobs_status_createdAt_idx" ON "generation_jobs"("status", "createdAt");
CREATE INDEX "generation_usage_org_id_created_at_idx" ON "generation_usage"("org_id", "created_at");
CREATE INDEX "generation_usage_tenant_id_created_at_idx" ON "generation_usage"("tenant_id", "created_at");
