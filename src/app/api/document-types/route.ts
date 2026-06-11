import { NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { seedDocumentTypes } from "@/lib/seed-document-types";

export const dynamic = "force-dynamic";

let seeded = false;

export async function GET() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!seeded) {
    try {
      await seedDocumentTypes();
    } catch {}
    seeded = true;
  }

  const types = await prisma.documentType.findMany({
    where: { enabled: true },
    orderBy: { sortOrder: "asc" },
    select: {
      key: true,
      label: true,
      blurb: true,
      icon: true,
      gradient: true,
      sortOrder: true,
      dependsOn: true,
      includeInFullFlow: true,
    },
  });

  return NextResponse.json({ ok: true, data: serialize(types) });
}
