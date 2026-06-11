import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string };
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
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
  const targetId = params.id;
  const role = body.role ? String(body.role) : undefined;

  if (role && !["user", "admin"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (role) data.role = role;

  const user = await prisma.user.update({
    where: { id: targetId },
    data,
    select: { id: true, email: true, name: true, role: true },
  });

  return NextResponse.json({ ok: true, data: serialize(user) });
}
