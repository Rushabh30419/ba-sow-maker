import { route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { authorizeTenant } from "@/lib/authz";
import {
  getTenantSettings,
  saveTenantSettings,
  invalidateResolvedSettings,
  WORKSPACE_SETTING_KEYS,
  DEFAULTS,
  type SettingKey,
} from "@/lib/settings";
import { workspaceSettingsSchema } from "@/lib/validation";
import { BadRequestError } from "@/lib/errors";

export const dynamic = "force-dynamic";

type Params = { tenantId: string };
type Body = Partial<Record<SettingKey, string | null>>;

export const GET = route<Params>({}, async ({ params, userId }) => {
  const ctx = await authorizeTenant(userId, params.tenantId);
  ctx.require("tenant.read");

  return {
    settings: await getTenantSettings(params.tenantId),
    keys: WORKSPACE_SETTING_KEYS,
    defaults: Object.fromEntries(WORKSPACE_SETTING_KEYS.map((k) => [k, DEFAULTS[k]])),
  };
});

export const PUT = route<Params, Body>(
  { body: workspaceSettingsSchema },
  async ({ params, userId, body, req }) => {
    const ctx = await authorizeTenant(userId, params.tenantId);
    ctx.require("tenant.update");

    const keys = WORKSPACE_SETTING_KEYS.filter((k) => k in body);
    if (keys.length === 0) throw new BadRequestError("No workspace settings were supplied.");

    await saveTenantSettings(params.tenantId, body);
    // Every member's resolved view changes, so the read-through cache goes.
    await invalidateResolvedSettings();

    await audit({
      action: "tenant.settings_changed",
      actorId: userId,
      orgId: ctx.orgId,
      tenantId: params.tenantId,
      targetType: "tenant",
      targetId: params.tenantId,
      // Key names only. A logo is a data URL of arbitrary size and the SOW
      // format is the firm's template; neither belongs in an audit row.
      metadata: { keys },
      req,
    });

    return { settings: await getTenantSettings(params.tenantId) };
  }
);
