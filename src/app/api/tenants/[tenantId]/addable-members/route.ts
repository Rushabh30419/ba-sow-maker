import { route } from "@/lib/api";
import { listAddableMembers } from "@/lib/tenants";

export const dynamic = "force-dynamic";

type Params = { tenantId: string };

/** Organization members not yet in this workspace. Drives the add picker. */
export const GET = route<Params>({}, async ({ userId, params }) => ({
  candidates: await listAddableMembers(userId, params.tenantId),
}));
