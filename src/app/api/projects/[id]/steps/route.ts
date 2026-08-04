import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { listSteps } from "@/lib/deliverables";

export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>({}, async ({ params, userId }) => ({
  steps: serialize(await listSteps(userId, params.id)),
}));
