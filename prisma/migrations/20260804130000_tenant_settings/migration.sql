-- Branding belongs to the workspace, not to whoever happens to be exporting.
-- Two colleagues in one workspace were producing the same client's SOW with
-- different logos and different colours.
CREATE TABLE IF NOT EXISTS "tenant_settings" (
  "id"         TEXT PRIMARY KEY,
  "tenant_id"  TEXT NOT NULL,
  "key"        TEXT NOT NULL,
  "value"      TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id")
    REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_settings_tenant_id_key_key"
  ON "tenant_settings" ("tenant_id", "key");

-- Carry existing branding forward so nobody's exports change appearance.
--
-- Only for workspaces with exactly one member: in a shared workspace there is
-- no way to know whose branding should win, and silently promoting one member's
-- colours over everyone else's would be worse than leaving the default.
INSERT INTO "tenant_settings" ("id", "tenant_id", "key", "value", "created_at", "updated_at")
SELECT gen_random_uuid(), tm."tenant_id", us."setting_key", us."setting_value", now(), now()
FROM "user_settings" us
JOIN "tenant_memberships" tm ON tm."user_id" = us."user_id"
JOIN (
  SELECT "tenant_id" FROM "tenant_memberships" GROUP BY "tenant_id" HAVING count(*) = 1
) solo ON solo."tenant_id" = tm."tenant_id"
WHERE us."setting_key" IN ('app_name', 'logo_url', 'watermark_url', 'brand_primary', 'brand_secondary', 'brand_accent', 'sow_format')
  AND us."setting_value" IS NOT NULL
ON CONFLICT ("tenant_id", "key") DO NOTHING;
