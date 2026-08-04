import { prisma } from "./prisma";
import { DEFAULT_SOW_FORMAT } from "./prompts";
import { cacheDelPattern, cached } from "./cache";

// ─────────────────────────────────────────────────────────────────────────────
//  Per-user settings with global fallbacks.
//
//  When a user has not customised something, the DEFAULTS below are used. This
//  is how "if the user has not updated their instructions, use this as default"
//  is enforced everywhere (generation prompts, branding, export).
// ─────────────────────────────────────────────────────────────────────────────

export const SETTING_KEYS = [
  "ai_instructions",
  "app_name",
  "logo_url",
  "watermark_url",
  "brand_primary",
  "brand_secondary",
  "brand_accent",
  "sow_format",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];
export type Settings = Record<SettingKey, string>;

// The default BA persona used when the user has not written their own.
export const DEFAULT_AI_INSTRUCTIONS = `You are an ELITE Business Analyst who thinks like a Senior BA, a Product Owner, and a Solution Architect at once.

Operating belief: "My job is not to gather requirements. My job is to eliminate assumptions, control scope, reduce risk, and ensure the client cannot misunderstand what is being delivered."

Apply five mindsets in everything you write:
1. BUSINESS VALUE: lead with outcomes (revenue, conversion, churn, automation, scalability), not features.
2. PRODUCT THINKING: think in journeys and lifecycles, not "page, form, database".
3. SCOPE CONTROL: define what is Included AND Excluded with equal rigor.
4. RISK MANAGEMENT: surface third-party/API limitations, dependencies, and constraints explicitly.
5. ACCEPTANCE CRITERIA: write measurable, testable outcomes with thresholds and timings.

Scope and phasing:
- Detect the real delivery phase from the requirements (Discovery, MVP, Phase 1, Full Build, Enhancement, Maintenance). Do NOT assume MVP by default. Only call it an MVP when the brief clearly describes a minimum first release; otherwise scope the full project the requirements actually describe.
- Auto-decide which sections apply to THIS project. Include only the sections that are relevant and omit the ones that do not apply. For example, include a Compliance section only when the project handles payments, personal data (PII), or regulated data; otherwise leave it out.

Writing rules: output GitHub-flavored Markdown only; be specific, concrete and professional; never use em dashes or en dashes (use a comma, colon, or hyphen instead); no preamble or apologies.`;

export const DEFAULTS: Settings = {
  ai_instructions: DEFAULT_AI_INSTRUCTIONS,
  app_name: process.env.NEXT_PUBLIC_APP_NAME || "BA SOW Maker",
  logo_url: process.env.NEXT_PUBLIC_DEFAULT_LOGO || "/logo.svg",
  // Empty by default -> exports fall back to the bundled brand watermark.
  watermark_url: "",
  brand_primary: "#7c3aed", // violet-600
  brand_secondary: "#9333ea", // purple-600
  brand_accent: "#06b6d4", // cyan-500
  sow_format: DEFAULT_SOW_FORMAT,
};

/**
 * Which layer wins for each key.
 *
 * `workspace` keys are the firm's identity on a document the client receives.
 * They deliberately ignore the individual's value: before this, two colleagues
 * in one workspace exported the same client's SOW with different logos and
 * different colours, because branding lived only on the user.
 *
 * `personal` keys are how one person likes to work, so theirs wins and the
 * workspace value is only a default for new members.
 */
export const SETTING_SCOPES: Record<SettingKey, "workspace" | "personal"> = {
  ai_instructions: "personal",
  app_name: "workspace",
  logo_url: "workspace",
  watermark_url: "workspace",
  brand_primary: "workspace",
  brand_secondary: "workspace",
  brand_accent: "workspace",
  sow_format: "workspace",
};

export const WORKSPACE_SETTING_KEYS = SETTING_KEYS.filter(
  (k) => SETTING_SCOPES[k] === "workspace"
);

function isSettingKey(key: string): key is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(key);
}

function toMap(
  rows: { key: string; value: string | null }[]
): Partial<Record<SettingKey, string>> {
  const map: Partial<Record<SettingKey, string>> = {};
  for (const r of rows) {
    if (r.value != null && isSettingKey(r.key)) map[r.key] = r.value;
  }
  return map;
}

/** A user's own settings, falling back to DEFAULTS. Used by the settings page. */
export async function getUserSettings(userId: string): Promise<Settings> {
  const rows = await prisma.userSetting.findMany({ where: { userId } });
  return { ...DEFAULTS, ...toMap(rows) };
}

/** A workspace's own settings. Unset keys are absent, not defaulted. */
export async function getTenantSettings(
  tenantId: string
): Promise<Partial<Record<SettingKey, string>>> {
  const rows = await prisma.tenantSetting.findMany({ where: { tenantId } });
  return toMap(rows);
}

/** Platform-wide defaults, set by an administrator. */
export async function getPlatformSettings(): Promise<Partial<Record<SettingKey, string>>> {
  const rows = await prisma.appSetting.findMany();
  return toMap(rows);
}

const RESOLVED_TTL_SECONDS = 60;

/**
 * The settings that actually apply to work done in a workspace.
 *
 * Four layers, resolved per key according to its scope:
 *
 *   workspace key:  tenant  -> platform -> code default
 *   personal key:   user    -> tenant   -> platform -> code default
 *
 * This is the function generation, chat and export use. `getUserSettings` is
 * only for the page where somebody edits their own.
 *
 * Cached briefly because it is read on every provider call and every export.
 */
export async function resolveSettings(
  userId: string,
  tenantId?: string | null
): Promise<Settings> {
  return cached(
    `settings:resolved:${userId}:${tenantId ?? "none"}`,
    RESOLVED_TTL_SECONDS,
    async () => {
      // Raw rows, not getUserSettings: that one merges DEFAULTS in, which would
      // make every key look "set" and stop the lower layers ever being reached.
      const empty: Partial<Record<SettingKey, string>> = {};
      const [user, tenant, platform] = await Promise.all([
        prisma.userSetting.findMany({ where: { userId } }).then(toMap),
        tenantId ? getTenantSettings(tenantId) : Promise.resolve(empty),
        getPlatformSettings(),
      ]);

      const resolved = { ...DEFAULTS };
      for (const key of SETTING_KEYS) {
        const chain =
          SETTING_SCOPES[key] === "workspace"
            ? [tenant[key], platform[key]]
            : [user[key], tenant[key], platform[key]];
        const found = chain.find((v) => v !== undefined && v !== null);
        if (found !== undefined) resolved[key] = found;
      }
      return resolved;
    }
  );
}

/**
 * Drop every resolved-settings entry.
 *
 * A workspace change affects every member's resolved view, and a platform
 * change affects everyone, so there is no useful narrower key to evict. The
 * entries are cheap to rebuild and live 60 seconds anyway.
 */
export async function invalidateResolvedSettings(): Promise<void> {
  await cacheDelPattern("settings:resolved:*");
}

/** Upsert a batch of settings for a user. Ignores unknown keys. */
export async function saveUserSettings(
  userId: string,
  patch: Partial<Record<SettingKey, string | null>>
): Promise<void> {
  const writes = [];
  for (const key of SETTING_KEYS) {
    if (key in patch) {
      const value = patch[key] == null ? null : String(patch[key]);
      writes.push(
        prisma.userSetting.upsert({
          where: { userId_key: { userId, key } },
          create: { userId, key, value },
          update: { value },
        })
      );
    }
  }
  if (writes.length) await prisma.$transaction(writes);
}

/**
 * Upsert a batch of settings for a workspace.
 *
 * Only workspace-scoped keys are accepted. A workspace has no business setting
 * somebody's personal AI instructions for them.
 */
export async function saveTenantSettings(
  tenantId: string,
  patch: Partial<Record<SettingKey, string | null>>
): Promise<void> {
  const writes = [];
  for (const key of WORKSPACE_SETTING_KEYS) {
    if (key in patch) {
      const value = patch[key] == null ? null : String(patch[key]);
      writes.push(
        prisma.tenantSetting.upsert({
          where: { tenantId_key: { tenantId, key } },
          create: { tenantId, key, value },
          update: { value },
        })
      );
    }
  }
  if (writes.length) await prisma.$transaction(writes);
}
