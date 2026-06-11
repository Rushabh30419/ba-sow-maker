import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { seedDocumentTypes } from "@/lib/seed-document-types";
import { seedPricing } from "@/lib/usage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!isAdmin(user?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    await seedPricing();
    await seedDocumentTypes();
    return NextResponse.json({ ok: true, message: "Seed complete" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Seed failed" },
      { status: 500 }
    );
  }
}

let autoSeeded = false;

export async function GET() {
  if (autoSeeded) {
    return NextResponse.json({ ok: true, message: "already seeded" });
  }
  try {
    await seedPricing();
    await seedDocumentTypes();
    autoSeeded = true;
    return NextResponse.json({ ok: true, message: "Seed complete" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Seed failed" },
      { status: 500 }
    );
  }
}
