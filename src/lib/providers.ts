// Central registry of AI providers. A provider is "available" only when its
// API key env var is set, so the frontend can list exactly what's configured.

export type Protocol = "openai" | "anthropic";

export interface ProviderDef {
  key: string; // stable id used in DB + API
  label: string; // shown in the UI
  protocol: Protocol;
  envKey: string; // *_API_KEY
  envBase: string; // *_BASE_URL
  envModel: string; // *_MODEL
  defaultBase: string;
  defaultModel: string;
}

const REGISTRY: ProviderDef[] = [
  {
    key: "zai",
    label: "z.ai (Zhipu GLM)",
    protocol: "openai",
    envKey: "ZAI_API_KEY",
    envBase: "ZAI_BASE_URL",
    envModel: "ZAI_MODEL",
    defaultBase: "https://api.z.ai/api/coding/paas/v4",
    defaultModel: "glm-4.6",
  },
  {
    key: "minimax",
    label: "MiniMax",
    protocol: "openai",
    envKey: "MINIMAX_API_KEY",
    envBase: "MINIMAX_BASE_URL",
    envModel: "MINIMAX_MODEL",
    defaultBase: "https://api.minimax.io/v1",
    defaultModel: "MiniMax-Text-01",
  },
  {
    key: "deepseek",
    label: "DeepSeek",
    protocol: "openai",
    envKey: "DEEPSEEK_API_KEY",
    envBase: "DEEPSEEK_BASE_URL",
    envModel: "DEEPSEEK_MODEL",
    defaultBase: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
  },
  {
    key: "openrouter",
    label: "OpenRouter",
    protocol: "openai",
    envKey: "OPENROUTER_API_KEY",
    envBase: "OPENROUTER_BASE_URL",
    envModel: "OPENROUTER_MODEL",
    defaultBase: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4o-mini",
  },
  {
    key: "groq",
    label: "Groq",
    protocol: "openai",
    envKey: "GROQ_API_KEY",
    envBase: "GROQ_BASE_URL",
    envModel: "GROQ_MODEL",
    defaultBase: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
  },
  {
    key: "openai",
    label: "OpenAI",
    protocol: "openai",
    envKey: "OPENAI_API_KEY",
    envBase: "OPENAI_BASE_URL",
    envModel: "OPENAI_MODEL",
    defaultBase: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
  },
  {
    key: "anthropic",
    label: "Anthropic (Claude)",
    protocol: "anthropic",
    envKey: "ANTHROPIC_API_KEY",
    envBase: "ANTHROPIC_BASE_URL",
    envModel: "ANTHROPIC_MODEL",
    defaultBase: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-6",
  },
];

export interface ResolvedProvider {
  key: string;
  label: string;
  protocol: Protocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  maxTokens: number;
}

/** Full server-side resolution including the secret API key. */
export function resolveProvider(key: string): ResolvedProvider | null {
  const def = REGISTRY.find((p) => p.key === key);
  if (!def) return null;
  const apiKey = process.env[def.envKey];
  if (!apiKey) return null;
  // Per-provider override e.g. ZAI_MAX_TOKENS; default is high because reasoning
  // models spend part of the budget on hidden thinking tokens.
  const maxTokens =
    Number(process.env[`${def.key.toUpperCase()}_MAX_TOKENS`]) ||
    Number(process.env.AI_MAX_TOKENS) ||
    16000;
  return {
    key: def.key,
    label: def.label,
    protocol: def.protocol,
    baseUrl: process.env[def.envBase] || def.defaultBase,
    apiKey,
    model: process.env[def.envModel] || def.defaultModel,
    maxTokens,
  };
}

/** Safe list for the frontend, no API keys included. */
export function availableProviders() {
  return REGISTRY.filter((p) => !!process.env[p.envKey]).map((p) => ({
    key: p.key,
    label: p.label,
    model: process.env[p.envModel] || p.defaultModel,
  }));
}
