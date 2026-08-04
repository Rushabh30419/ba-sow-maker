import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { createJob, listJobs } from "@/lib/jobs";
import { startFullFlowJob } from "@/lib/job-runner";
import { startFullFlowSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

type Params = { id: string };
type Body = {
  provider: string;
  model?: string | null;
  focusNote?: string | null;
  types?: string[];
  useWebSearch?: boolean;
};

export const GET = route<Params>({}, async ({ params, userId }) => ({
  ok: true,
  data: serialize(await listJobs(userId, params.id)),
}));

export const POST = route<Params, Body>(
  { body: startFullFlowSchema },
  async ({ params, userId, body }) => {
    // createJob refuses when a run is already active for the project: two runs
    // would race on the same ProjectStep rows and one would silently overwrite
    // the other's version.
    const job = await createJob(userId, params.id, {
      provider: body.provider,
      model: body.model,
      focusNote: body.focusNote,
    });

    // Deliberately not awaited: the run outlives this request and reports its
    // progress on the row.
    void startFullFlowJob(
      job.id,
      params.id,
      userId,
      body.provider,
      body.model || null,
      body.focusNote || null,
      body.types,
      body.useWebSearch
    );

    return NextResponse.json({ ok: true, data: serialize(job) }, { status: 201 });
  }
);
