import { route } from "@/lib/api";
import { cancelJob } from "@/lib/jobs";

export const dynamic = "force-dynamic";

type Params = { id: string; jobId: string };

// The cancellation is written to the row before the local abort is signalled,
// so a run owned by another instance still stops at its next step boundary.
export const POST = route<Params>({}, async ({ params, userId }) => {
  await cancelJob(userId, params.id, params.jobId);
  return { ok: true };
});
