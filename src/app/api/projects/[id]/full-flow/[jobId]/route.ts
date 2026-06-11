import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; jobId: string };
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const job = await prisma.generationJob.findFirst({
    where: { id: params.jobId, projectId: params.id, userId },
  });
  if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true, data: serialize(job) });
}
