import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isAdmin = await requireAdmin(userId);
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const pricing = await prisma.modelPricing.findMany({
    where: { active: true },
    orderBy: [{ provider: "asc" }, { model: "asc" }],
  });

  return NextResponse.json({ ok: true, data: serialize(pricing) });
}

export async function POST(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isAdmin = await requireAdmin(userId);
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { provider, model, inputPerMtok, outputPerMtok } = body;

  if (!provider || !model || inputPerMtok == null || outputPerMtok == null) {
    return NextResponse.json({ error: "provider, model, inputPerMtok, outputPerMtok are required" }, { status: 400 });
  }

  const pricing = await prisma.modelPricing.upsert({
    where: { provider_model: { provider, model } },
    create: { provider, model, inputPerMtok, outputPerMtok },
    update: { inputPerMtok, outputPerMtok, active: true },
  });

  return NextResponse.json({ ok: true, data: serialize(pricing) });
}
