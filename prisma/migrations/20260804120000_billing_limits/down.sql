ALTER TABLE "organizations"
  DROP COLUMN IF EXISTS "billing_email",
  DROP COLUMN IF EXISTS "monthly_cost_limit_usd";
