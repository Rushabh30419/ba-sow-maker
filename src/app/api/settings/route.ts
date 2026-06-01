import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth";
import {
  getUserSettings,
  saveUserSettings,
  DEFAULTS,
  SETTING_KEYS,
  type SettingKey,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

// Return the current user's settings (with defaults filled in) + the defaults
// themselves so the UI can show "Reset to default".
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

// Upsert one or more of the user's settings.
export async function PUT(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const patch: Partial<Record<SettingKey, string | null>> = {};
  for (const key of SETTING_KEYS) {
    if (key in body) patch[key] = body[key] == null ? null : String(body[key]);
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  await saveUserSettings(userId, patch);
  return NextResponse.json({ ok: true });
}
