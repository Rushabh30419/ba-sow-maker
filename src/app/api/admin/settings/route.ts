import { route } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import {
  getPlatformSettings,
  invalidateResolvedSettings,
  SETTING_KEYS,
  type SettingKey,
} from "@/lib/settings";
import { settingsSchema } from "@/lib/validation";
import { BadRequestError } from "@/lib/errors";

export const dynamic = "force-dynamic";

type Body = Partial<Record<SettingKey, string | null>>;

export const GET = route({ admin: true }, async () => ({
  ok: true,
  data: await getPlatformSettings(),
}));

// Platform-wide defaults: the layer beneath every workspace and every user.
// This route previously wrote whatever keys the body happened to contain, with
// no allow-list, no validation and no audit trail.
export const PATCH = route<Record<string, string>, Body>(
  { admin: true, body: settingsSchema },
  async ({ userId, body, req }) => {
    const keys = SETTING_KEYS.filter((k) => k in body);
    if (keys.length === 0) throw new BadRequestError("No known settings were supplied.");

    await prisma.$transaction(
      keys.map((key) => {
        const value = body[key] == null ? null : String(body[key]);
        return prisma.appSetting.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        });
      })
    );
    await invalidateResolvedSettings();

    await audit({
      action: "admin.settings_changed",
      actorId: userId,
      targetType: "app_setting",
      metadata: { keys },
      req,
    });

    return { ok: true, data: await getPlatformSettings() };
  }
);
