-- A monthly ceiling on provider spend, per organization. Null means "use the
-- plan default", which is not the same as unlimited: only the enterprise plan
-- is unlimited.
ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "monthly_cost_limit_usd" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "billing_email" TEXT;
