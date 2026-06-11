import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth";
import {
  getUserSettings,
  saveUserSettings,
  DEFAULTS,
  SETTING_KEYS,
  type SettingKey,
} from "@/lib/settings";
import { settingsSchema, validateBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const settings = await getUserSettings(userId);
  return NextResponse.json({ settings, defaults: DEFAULTS });
}

export async function PUT(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(settingsSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const patch: Partial<Record<SettingKey, string | null>> = {};
  for (const key of SETTING_KEYS) {
    if (key in body) patch[key] = body[key as keyof typeof body] == null ? null : String(body[key as keyof typeof body]);
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  await saveUserSettings(userId, patch);
  return NextResponse.json({ ok: true });
}
