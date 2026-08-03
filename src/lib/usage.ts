import { prisma } from "./prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { resolveTenantScope } from "./tenancy";

export interface UsageData {
  inputTokens: number;
  outputTokens: number;
}

export interface RecordUsageOpts {
  userId: string;
  projectId?: string;
  stepKey?: string;
  jobId?: string;
  kind: "step" | "chat" | "full_flow" | "embedding" | "search";
  provider: string;
  model: string;
  usage: UsageData;
  durationMs?: number;
}

/**
 * Tenant scope for a usage row. Prefers the project's own tenant so a usage
 * record can never be attributed to a different tenant from the work that
 * produced it; project-less calls (embedding, web search) fall back to the
 * acting user's first tenant.
 */
async function usageScope(
  userId: string,
  projectId?: string
): Promise<{ orgId: string; tenantId: string }> {
  if (projectId) {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { orgId: true, tenantId: true },
    });
    if (project) return project;
  }
  const scope = await resolveTenantScope(userId);
  return { orgId: scope.orgId, tenantId: scope.tenantId };
}

export async function recordUsage(opts: RecordUsageOpts): Promise<void> {
  const costUsd = await computeCost(opts.provider, opts.model, opts.usage);
  const scope = await usageScope(opts.userId, opts.projectId);

  await prisma.generationUsage.create({
    data: {
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      userId: opts.userId,
      projectId: opts.projectId,
      stepKey: opts.stepKey,
      jobId: opts.jobId,
      kind: opts.kind,
      provider: opts.provider,
      model: opts.model,
      inputTokens: opts.usage.inputTokens,
      outputTokens: opts.usage.outputTokens,
      costUsd,
      durationMs: opts.durationMs,
    },
  });
}

export async function computeCost(
  provider: string,
  model: string,
  usage: UsageData
): Promise<Decimal> {
  const pricing = await prisma.modelPricing.findFirst({
    where: {
      provider,
      model,
      active: true,
    },
  });

  if (!pricing) {
    return new Decimal(0);
  }

  const inputCost = new Decimal(usage.inputTokens)
    .div(1_000_000)
    .mul(pricing.inputPerMtok);
  const outputCost = new Decimal(usage.outputTokens)
    .div(1_000_000)
    .mul(pricing.outputPerMtok);

  return inputCost.plus(outputCost);
}

export async function seedPricing(): Promise<void> {
  const rows = [
    { provider: "anthropic", model: "claude-sonnet-4-6", inputPerMtok: 3.0, outputPerMtok: 15.0 },
    { provider: "anthropic", model: "claude-haiku-4-5", inputPerMtok: 1.0, outputPerMtok: 5.0 },
    { provider: "anthropic", model: "claude-opus-4-8", inputPerMtok: 5.0, outputPerMtok: 25.0 },
    { provider: "deepseek", model: "deepseek-chat", inputPerMtok: 0.27, outputPerMtok: 1.1 },
    { provider: "zai", model: "glm-4.6", inputPerMtok: 0.6, outputPerMtok: 2.2 },
    { provider: "openai", model: "gpt-4o", inputPerMtok: 2.5, outputPerMtok: 10.0 },
    { provider: "openai", model: "gpt-4o-mini", inputPerMtok: 0.15, outputPerMtok: 0.6 },
    { provider: "groq", model: "llama-3.3-70b-versatile", inputPerMtok: 0.59, outputPerMtok: 0.79 },
    { provider: "minimax", model: "MiniMax-Text-01", inputPerMtok: 0.1, outputPerMtok: 0.1 },
    { provider: "openrouter", model: "openai/gpt-4o-mini", inputPerMtok: 0.15, outputPerMtok: 0.6 },
  ];

  for (const r of rows) {
    await prisma.modelPricing.upsert({
      where: { provider_model: { provider: r.provider, model: r.model } },
      create: {
        provider: r.provider,
        model: r.model,
        inputPerMtok: r.inputPerMtok,
        outputPerMtok: r.outputPerMtok,
      },
      update: {
        inputPerMtok: r.inputPerMtok,
        outputPerMtok: r.outputPerMtok,
      },
    });
  }
}
