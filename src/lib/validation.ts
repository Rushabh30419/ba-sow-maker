import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
//  Passwords
//
//  Applied to new and changed passwords only. Existing accounts are never
//  re-validated at login, so raising the policy cannot lock anyone out.
// ─────────────────────────────────────────────────────────────────────────────

// The handful of passwords that dominate every credential-stuffing list. A
// full breach corpus belongs behind an API, not in the bundle; this catches the
// worst offenders at zero cost.
const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "passw0rd",
  "12345678",
  "123456789",
  "1234567890",
  "qwertyuiop",
  "qwerty123",
  "letmein123",
  "welcome123",
  "admin12345",
  "iloveyou123",
  "administrator",
  "changeme123",
]);

export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  .max(200, "Password must be at most 200 characters.")
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p), {
    message: "Password must contain both upper and lower case letters.",
  })
  .refine((p) => /[0-9]/.test(p) || /[^A-Za-z0-9]/.test(p), {
    message: "Password must contain a number or a symbol.",
  })
  .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), {
    message: "That password is too common. Choose something less guessable.",
  });

export const registerSchema = z
  .object({
    email: z.string().email("Enter a valid email address."),
    password: passwordSchema,
    name: z.string().trim().max(200).optional(),
  })
  .refine(
    (v) => {
      const local = v.email.split("@")[0]?.toLowerCase() ?? "";
      return local.length < 4 || !v.password.toLowerCase().includes(local);
    },
    { message: "Password must not contain your email address.", path: ["password"] }
  );

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Your current password is required."),
  newPassword: passwordSchema,
});

export const switchTenantSchema = z.object({
  tenantId: z.string().uuid("Select a valid workspace."),
});

// ─────────────────────────────────────────────────────────────────────────────
//  Organizations
// ─────────────────────────────────────────────────────────────────────────────

const orgRoleSchema = z.enum(["OWNER", "ADMIN", "BILLING", "MEMBER", "GUEST"]);
const tenantRoleSchema = z.enum(["ADMIN", "MANAGER", "CONTRIBUTOR", "VIEWER"]);

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200),
  slug: z
    .string()
    .trim()
    .max(40)
    .regex(/^[a-zA-Z0-9- ]*$/, "Use letters, numbers, spaces and hyphens only.")
    .optional(),
  tenantName: z.string().trim().max(200).optional(),
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(1, "Name cannot be empty.").max(200).optional(),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[a-zA-Z0-9- ]+$/, "Use letters, numbers, spaces and hyphens only.")
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const changeMemberRoleSchema = z.object({
  role: orgRoleSchema,
});

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  orgRole: orgRoleSchema.default("MEMBER"),
  tenantId: z.string().uuid().nullish(),
  tenantRole: tenantRoleSchema.nullish(),
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(1, "An invitation token is required.").max(200),
});

// ─────────────────────────────────────────────────────────────────────────────
//  Workspaces (tenants)
// ─────────────────────────────────────────────────────────────────────────────

export const createTenantSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200),
  slug: z
    .string()
    .trim()
    .max(40)
    .regex(/^[a-zA-Z0-9- ]*$/, "Use letters, numbers, spaces and hyphens only.")
    .optional(),
});

export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(1, "Name cannot be empty.").max(200).optional(),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[a-zA-Z0-9- ]+$/, "Use letters, numbers, spaces and hyphens only.")
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const addTenantMemberSchema = z.object({
  userId: z.string().uuid("Select a person to add."),
  role: tenantRoleSchema.default("CONTRIBUTOR"),
});

export const changeTenantMemberRoleSchema = z.object({
  role: tenantRoleSchema,
});

// ─────────────────────────────────────────────────────────────────────────────
//  Users
// ─────────────────────────────────────────────────────────────────────────────

export const updateProfileSchema = z
  .object({
    name: z.string().trim().max(200).nullable().optional(),
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const adminUpdateUserSchema = z
  .object({
    role: z.enum(["user", "admin"]).optional(),
    status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().max(200).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]).optional(),
  role: z.enum(["user", "admin"]).optional(),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(500),
  /// Target workspace. Omitted means the caller's first tenant, which is what
  /// every user with only a personal organization has.
  tenantId: z.string().uuid().optional(),
  clientName: z.string().trim().max(500).optional(),
  requirements: z.string().max(500_000).optional(),
  provider: z.string().max(100).optional(),
  model: z.string().max(200).optional(),
  logoUrl: z.string().max(2000).optional(),
});

export const listProjectsSchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  tenantId: z.string().uuid().optional(),
  search: z.string().trim().max(200).optional(),
  status: z.enum(["draft", "in_progress", "completed"]).optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(500).optional(),
  clientName: z.string().trim().max(500).nullable().optional(),
  requirements: z.string().max(500_000).nullable().optional(),
  focusNote: z.string().max(50_000).nullable().optional(),
  provider: z.string().max(100).nullable().optional(),
  model: z.string().max(200).nullable().optional(),
  logoUrl: z.string().max(2000).nullable().optional(),
  status: z.string().max(50).optional(),
});

export const generateSchema = z.object({
  stepKey: z.string().min(1, "stepKey is required.").max(100),
  updateNote: z.string().max(50_000).optional(),
  focusNote: z.string().max(50_000).optional(),
  milestoneCount: z.number().int().min(1).max(20).optional(),
  provider: z.string().max(100).optional(),
  model: z.string().max(200).optional(),
  useWebSearch: z.boolean().optional(),
});

export const createContextSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200),
});

export const updateContextSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200),
});

export const updateBillingSchema = z.object({
  plan: z.string().trim().min(1).max(50).optional(),
  // Null is meaningful: it clears the override and returns to the plan default.
  monthlyCostLimitUsd: z.number().min(0).max(1_000_000).nullable().optional(),
  billingEmail: z.string().trim().email().max(320).nullable().optional(),
});

export const markNotificationsReadSchema = z.object({
  ids: z.array(z.string().uuid()).max(200).optional(),
});

export const updateStepSchema = z.object({
  content: z.string().min(1, "A deliverable cannot be empty.").max(500_000),
  updateNote: z.string().trim().max(500).optional(),
});

export const restoreVersionSchema = z.object({
  version: z.coerce.number().int().positive(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, "Message is required.").max(100_000),
  useWebSearch: z.boolean().optional(),
});

export const settingsSchema = z.object({
  ai_instructions: z.string().max(100_000).optional(),
  app_name: z.string().trim().max(200).optional(),
  logo_url: z.string().max(2000).optional(),
  watermark_url: z.string().max(2000).optional(),
  brand_primary: z.string().max(20).optional(),
  brand_secondary: z.string().max(20).optional(),
  brand_accent: z.string().max(20).optional(),
  sow_format: z.string().max(200_000).optional(),
});

export const documentTypeSchema = z.object({
  key: z.string().trim().min(1).max(100),
  label: z.string().trim().min(1).max(200),
  blurb: z.string().max(2000).optional(),
  icon: z.string().max(200).optional(),
  gradient: z.string().max(200).optional(),
  sortOrder: z.number().int().min(0).optional(),
  enabled: z.boolean().optional(),
  systemPrompt: z.string().max(200_000).optional(),
  userTemplate: z.string().max(200_000).optional(),
  formatMd: z.string().max(200_000).optional(),
  dependsOn: z.array(z.string()).optional(),
  includeInFullFlow: z.boolean().optional(),
});

export const startFullFlowSchema = z.object({
  provider: z.string().min(1).max(100),
  model: z.string().max(200).optional(),
  focusNote: z.string().max(50_000).optional(),
  types: z.array(z.string()).optional(),
  useWebSearch: z.boolean().optional(),
});

export function validateBody<T>(schema: z.ZodSchema<T>, body: unknown): T {
  return schema.parse(body);
}

export function formatZodError(err: z.ZodError): string {
  return err.issues.map((e) => e.message).join("; ");
}
