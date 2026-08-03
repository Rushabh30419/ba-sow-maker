import { route } from "@/lib/api";
import { listMembers } from "@/lib/organizations";

export const dynamic = "force-dynamic";

type Params = { orgId: string };

export const GET = route<Params>({}, async ({ userId, params }) => ({
  members: await listMembers(userId, params.orgId),
}));
