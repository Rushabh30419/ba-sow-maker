import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEFAULT_SOW_FORMAT } from "@/lib/prompts";

export const dynamic = "force-dynamic";

const DEFAULTS: Record<string, string> = {
  logo_url: process.env.NEXT_PUBLIC_DEFAULT_LOGO || "/logo.svg",
  app_name: process.env.NEXT_PUBLIC_APP_NAME || "BA SOW Maker",
  sow_format: DEFAULT_SOW_FORMAT,
};

// Return all settings, falling back to defaults for anything unset.
export async function GET() {
  const rows = await prisma.appSetting.findMany();
  const settings: Record<string, string> = { ...DEFAULTS };
  for (const r of rows) if (r.value != null) settings[r.key] = r.value;
  return NextResponse.json({ settings, defaults: DEFAULTS });
}

// Upsert one or more settings: { logo_url?, app_name?, sow_format? }
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const allowed = ["logo_url", "app_name", "sow_format"];
  const writes = [];
  for (const key of allowed) {
    if (key in body) {
      const value = body[key] == null ? null : String(body[key]);
      writes.push(
        prisma.appSetting.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        })
      );
    }
  }
  if (writes.length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  await prisma.$transaction(writes);
  return NextResponse.json({ ok: true });
}
