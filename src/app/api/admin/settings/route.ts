import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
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

  const settings = await prisma.appSetting.findMany();
  const map: Record<string, string | null> = {};
  for (const s of settings) map[s.key] = s.value;

  return NextResponse.json({ ok: true, data: map });
}

export async function PATCH(req: NextRequest) {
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
  const writes = [];

  for (const [key, value] of Object.entries(body)) {
    if (typeof key !== "string") continue;
    writes.push(
      prisma.appSetting.upsert({
        where: { key },
        create: { key, value: value == null ? null : String(value) },
        update: { value: value == null ? null : String(value) },
      })
    );
  }

  if (writes.length) await prisma.$transaction(writes);

  return NextResponse.json({ ok: true });
}
