import { route } from "@/lib/api";
import {
  getUserSettings,
  saveUserSettings,
  invalidateResolvedSettings,
  DEFAULTS,
  SETTING_KEYS,
  SETTING_SCOPES,
  type SettingKey,
} from "@/lib/settings";
import { settingsSchema } from "@/lib/validation";
import { BadRequestError } from "@/lib/errors";

export const dynamic = "force-dynamic";

type Body = Partial<Record<SettingKey, string>>;

export const GET = route({}, async ({ userId }) => ({
  settings: await getUserSettings(userId),
  defaults: DEFAULTS,
  // So the page can say which of these its workspace overrides.
  scopes: SETTING_SCOPES,
}));

export const PUT = route<Record<string, string>, Body>(
  { body: settingsSchema },
  async ({ userId, body }) => {
    const keys = SETTING_KEYS.filter((k) => k in body);
    if (keys.length === 0) throw new BadRequestError("No known settings were supplied.");

    await saveUserSettings(
      userId,
      Object.fromEntries(keys.map((k) => [k, body[k] ?? null]))
    );
    await invalidateResolvedSettings();

    return { ok: true, settings: await getUserSettings(userId) };
  }
);
