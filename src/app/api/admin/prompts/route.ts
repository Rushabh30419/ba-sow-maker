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

  const types = await prisma.documentType.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      key: true,
      label: true,
      systemPrompt: true,
      userTemplate: true,
      formatMd: true,
    },
  });

  return NextResponse.json({ ok: true, data: serialize(types) });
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
  const { documentTypeKey, field, newValue } = body;

  if (!documentTypeKey || !field) {
    return NextResponse.json({ error: "documentTypeKey and field are required" }, { status: 400 });
  }

  if (!["systemPrompt", "userTemplate", "formatMd"].includes(field)) {
    return NextResponse.json({ error: "Invalid field" }, { status: 400 });
  }

  const docType = await prisma.documentType.findUnique({ where: { key: documentTypeKey } });
  if (!docType) {
    return NextResponse.json({ error: "Document type not found" }, { status: 404 });
  }

  const previousValue = (docType as Record<string, unknown>)[field] as string | null;

  await prisma.promptVersion.create({
    data: {
      documentTypeKey,
      field,
      previousValue,
      newValue: newValue || null,
      changedById: userId,
    },
  });

  const updated = await prisma.documentType.update({
    where: { key: documentTypeKey },
    data: { [field]: newValue || null },
  });

  return NextResponse.json({ ok: true, data: serialize(updated) });
}
