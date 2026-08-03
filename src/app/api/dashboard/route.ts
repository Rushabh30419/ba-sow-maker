import { route } from "@/lib/api";
import { getWorkspaceDashboard } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

/**
 * Metrics for one workspace. Without `tenantId` the caller's active workspace
 * is used; with it, membership is verified before anything is counted.
 */
export const GET = route({}, async ({ userId, query }) => ({
  dashboard: await getWorkspaceDashboard(userId, query.tenantId || null),
}));
