import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  name: z.string().trim().max(200).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(500),
  clientName: z.string().trim().max(500).optional(),
  requirements: z.string().max(500_000).optional(),
  provider: z.string().max(100).optional(),
  model: z.string().max(200).optional(),
  logoUrl: z.string().max(2000).optional(),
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

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, "Message is required.").max(100_000),
  useWebSearch: z.boolean().optional(),
});

export const createContextSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(200),
});

export const updateContextSchema = z.object({
  name: z.string().trim().min(1).max(200),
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
