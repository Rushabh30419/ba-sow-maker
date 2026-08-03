-- ─────────────────────────────────────────────────────────────────────────────
--  ROLLBACK for 20260803120000_multi_tenancy
--
--  Prisma has no built-in down migrations, so this is applied by hand:
--
--      psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 \
--        -f prisma/migrations/20260803120000_multi_tenancy/down.sql
--      psql "$DATABASE_URL" -c \
--        "DELETE FROM _prisma_migrations WHERE migration_name = '20260803120000_multi_tenancy';"
--
--  Safe to run: it only drops what the migration added. No pre-existing row is
--  deleted and no pre-existing column is touched. Organizations, tenants,
--  memberships and audit logs created since the migration ARE lost, which is
--  the point.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "projects"         DROP CONSTRAINT IF EXISTS "projects_org_id_fkey";
ALTER TABLE "projects"         DROP CONSTRAINT IF EXISTS "projects_tenant_id_fkey";
ALTER TABLE "documents"        DROP CONSTRAINT IF EXISTS "documents_org_id_fkey";
ALTER TABLE "documents"        DROP CONSTRAINT IF EXISTS "documents_tenant_id_fkey";
ALTER TABLE "chat_contexts"    DROP CONSTRAINT IF EXISTS "chat_contexts_org_id_fkey";
ALTER TABLE "chat_contexts"    DROP CONSTRAINT IF EXISTS "chat_contexts_tenant_id_fkey";
ALTER TABLE "generation_jobs"  DROP CONSTRAINT IF EXISTS "generation_jobs_org_id_fkey";
ALTER TABLE "generation_jobs"  DROP CONSTRAINT IF EXISTS "generation_jobs_tenant_id_fkey";
ALTER TABLE "generation_usage" DROP CONSTRAINT IF EXISTS "generation_usage_org_id_fkey";
ALTER TABLE "generation_usage" DROP CONSTRAINT IF EXISTS "generation_usage_tenant_id_fkey";
ALTER TABLE "document_chunks"  DROP CONSTRAINT IF EXISTS "document_chunks_tenant_id_fkey";

DROP INDEX IF EXISTS "projects_tenant_id_updated_at_idx";
DROP INDEX IF EXISTS "projects_org_id_idx";
DROP INDEX IF EXISTS "documents_tenant_id_created_at_idx";
DROP INDEX IF EXISTS "chat_contexts_tenant_id_idx";
DROP INDEX IF EXISTS "document_chunks_tenant_id_idx";
DROP INDEX IF EXISTS "generation_jobs_tenant_id_createdAt_idx";
DROP INDEX IF EXISTS "generation_jobs_status_createdAt_idx";
DROP INDEX IF EXISTS "generation_usage_org_id_created_at_idx";
DROP INDEX IF EXISTS "generation_usage_tenant_id_created_at_idx";

ALTER TABLE "projects"         DROP COLUMN IF EXISTS "org_id", DROP COLUMN IF EXISTS "tenant_id";
ALTER TABLE "documents"        DROP COLUMN IF EXISTS "org_id", DROP COLUMN IF EXISTS "tenant_id";
ALTER TABLE "chat_contexts"    DROP COLUMN IF EXISTS "org_id", DROP COLUMN IF EXISTS "tenant_id";
ALTER TABLE "generation_jobs"  DROP COLUMN IF EXISTS "org_id", DROP COLUMN IF EXISTS "tenant_id";
ALTER TABLE "generation_usage" DROP COLUMN IF EXISTS "org_id", DROP COLUMN IF EXISTS "tenant_id";
ALTER TABLE "document_chunks"  DROP COLUMN IF EXISTS "tenant_id";

DROP TABLE IF EXISTS "audit_logs";
DROP TABLE IF EXISTS "tenant_memberships";
DROP TABLE IF EXISTS "organization_memberships";
DROP TABLE IF EXISTS "tenants";
DROP TABLE IF EXISTS "organizations";

DROP TYPE IF EXISTS "MembershipStatus";
DROP TYPE IF EXISTS "EntityStatus";
DROP TYPE IF EXISTS "TenantRole";
DROP TYPE IF EXISTS "OrgRole";
