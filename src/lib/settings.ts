import { prisma } from "./prisma";
import { DEFAULT_SOW_FORMAT } from "./prompts";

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

/** Resolve a user's settings, falling back to DEFAULTS for anything unset. */
export async function getUserSettings(userId: string): Promise<Settings> {
  const rows = await prisma.userSetting.findMany({ where: { userId } });
  const settings: Settings = { ...DEFAULTS };
  for (const r of rows) {
    if (r.value != null && (SETTING_KEYS as readonly string[]).includes(r.key)) {
      settings[r.key as SettingKey] = r.value;
    }
  }
  return settings;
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
