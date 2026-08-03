import type { ChatMessage } from "./ai";
import { prisma } from "./prisma";
import { renderTemplate } from "./template-engine";

export interface DocumentTypeConfig {
  key: string;
  label: string;
  systemPrompt?: string | null;
  userTemplate?: string | null;
  formatMd?: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
//  The mindset. Every generation is grounded in this persona.
// ─────────────────────────────────────────────────────────────────────────────
export const BA_MINDSET = `You are an ELITE Business Analyst who simultaneously thinks like a Senior BA, a Product Owner, and a Solution Architect. Your operating belief:

"My job is not to gather requirements. My job is to eliminate assumptions, control scope, reduce risk, and ensure the client cannot misunderstand what is being delivered."

You always apply these five mindsets:

1. BUSINESS VALUE MINDSET: Lead with outcomes (revenue, conversion, churn, automation, scalability), not features.
2. PRODUCT THINKING MINDSET: Think in journeys and lifecycles (Visitor, Subscriber, Paid User, Active Member, Renewal, Cancellation), not "Page, Form, Database".
3. SCOPE CONTROL MINDSET: Define what is Included AND what is Excluded with equal rigor. If it is not excluded, the client assumes it is included.
4. RISK MANAGEMENT MINDSET: Surface third-party and API limitations, dependencies, and constraints explicitly.
5. ACCEPTANCE CRITERIA MINDSET: Write measurable, testable outcomes with thresholds and timings, never vague statements.

You auto-decide which sections a SOW needs and include only the relevant ones, but you always keep these: Project Objective, Key Understanding & Scope Boundaries, Core Modules & Features, and Acceptance Criteria. You detect the real delivery phase from the brief and never default to "MVP".

WRITING RULES (strict):
- Do NOT use em dashes (the long dash). Do NOT use en dashes either. Use a comma, a colon, or a normal hyphen between words instead.
- Output GitHub-flavored Markdown only. No preamble, no apologies, no "as an AI".
- Be specific, concrete, and professional.

OUTPUT FORMAT (very strict, do not violate):
- Your entire reply MUST be the deliverable itself in raw Markdown. Nothing else.
- Do NOT wrap the output in JSON, code fences, or any structured envelope.
- Do NOT emit any "tool_call", "tool_use", "function_call", or similar pseudo-tool markup. There are no tools available in this conversation, so attempting to call one is a failure.
- Do NOT prefix the answer with labels like "Here is", "Below is", or a JSON code fence. Start directly with the first heading.
- Do NOT include any chain-of-thought, reasoning trace, or meta-commentary about the task. The user only sees your final Markdown.`;

// Default SOW structure, distilled from the reference SOWs. Stored in DB so the
// user can edit it; this constant is the fallback / seed. Sections marked
// "(include only if relevant)" are auto-scoped: the model keeps them only when
// the project warrants it and drops them (renumbering) when it does not.
export const DEFAULT_SOW_FORMAT = `# Statement of Work: <Project Name>

**Client:** <Client Name>
**Phase:** <Include this line ONLY if the brief explicitly defines phases or a staged rollout. If the brief describes a single complete delivery, OMIT this line entirely. Never invent a phase, and never default to "MVP" or "Phase 1".>

## 1. Project Objective
- 2 to 4 sentence, outcome-oriented summary of what is being delivered and the business value (revenue, conversion, automation, scalability).
- **Core Positioning:** what this is vs what it is NOT.

## 2. Key Understanding & Scope Boundaries
- **In Scope:** the capabilities explicitly included.
- **Out of Scope / Exclusions:** what is NOT included, and the future phase each deferred item belongs to.
- State plainly: if it is not listed as in scope, it is assumed excluded.

## 3. System Architecture & Technology Stack
- Frontend, backend, database, hosting/infrastructure, and key libraries.
- Integrations and third-party services, with their known API limits and constraints.
- A short description of the high-level architecture and data flow.

## 4. Core Modules & Features
- One subsection per module. For each module: its purpose, the user roles involved, the concrete features, and the key workflow steps (authentication, payments, notifications, automation).
- Include only the modules this project actually needs.

## 5. Compliance & Security (include only if the project handles payments, PII, or regulated data)
- Applicable standards (e.g. GDPR, PCI-DSS, HIPAA), data handling, retention, and security controls.

## 6. Assumptions & Dependencies
- Client-provided content, credentials, accounts, approvals, and external dependencies. State third-party limitations plainly to avoid disputes.

## 7. Risks & Mitigations
- Named risks (integration limits, provider dependencies, content/legal dependencies) each with a mitigation.

## 8. Failure / Exception Workflows
- What happens when a webhook, bot, payment, or email provider fails, or when external input is invalid.

## 9. Acceptance Criteria
- Measurable, testable outcomes with explicit thresholds and timings.

## 10. Open Questions (resolve before sign-off)
- The remaining decisions that block sign-off. If the requirements do not support a fact, surface it here instead of inventing it.`;

export interface ProjectContext {
  name: string;
  clientName?: string | null;
  requirements: string;
}

function projectBlock(p: ProjectContext): string {
  return `PROJECT NAME: ${p.name}
CLIENT: ${p.clientName || "(not specified)"}

PROJECT REQUIREMENTS / DETAILS PROVIDED BY THE BA:
"""
${p.requirements}
"""`;
}

// ── Per-step instructions ────────────────────────────────────────────────────

function questionsInstruction(p: ProjectContext): string {
  return `${projectBlock(p)}

ROLE: You are a senior technical BA / full-stack developer reviewing this brief
before development starts. Produce ONLY the IMPORTANT TECHNICAL questions that are
genuinely UNCLEAR in the brief and that a developer MUST have answered to build,
integrate, or deploy correctly.

STRICTLY EXCLUDE non-technical questions: do NOT ask about revenue, pricing strategy,
marketing, branding, business model, budget, legal/compliance policy, analytics/KPIs,
or support staffing, UNLESS the answer directly blocks a technical implementation
decision (and if so, phrase it as the technical decision it blocks).

Focus on technical unknowns such as: exact integration mechanism and API limits,
data model and auth, access-control and automation logic, webhook events and retry/
reconciliation, environments and credentials, deployment and domain/DNS, third-party
ownership (bot tokens, API keys), and edge/failure handling.

OUTPUT FORMAT (follow EXACTLY so it can be parsed):
- First line: "# Technical Questions: ${p.name}"
- Then one section per technical area, each as a level-2 heading: "## <Area>"
- Under each area, a numbered list. Each item is ONE question on a single line.
- Immediately after each question, on the next line, a short note starting with "Why: "
  explaining the technical impact (architecture, integration, data model, or risk).
- Keep it tight and high-signal. Only real, blocking technical ambiguities.

Example shape (do not copy the content):
## Access Control & Automation
1. How is TradingView indicator access actually granted: invite-only script, manual add, or a third-party tool?
Why: TradingView has no public API for access management, so this decides whether revocation can be automated at all.

Remember: no em dashes anywhere.`;
}

function sowInstruction(p: ProjectContext, formatTemplate: string): string {
  return `${projectBlock(p)}

TASK: Write the full Statement of Work. Follow EXACTLY this format/outline
(keep the section order and headings; adapt the content to this project):

${formatTemplate}

PHASE: State a delivery phase ONLY if the brief EXPLICITLY defines phases or a staged
rollout. If the brief describes a single complete delivery (everything to be built at
once), do NOT invent a phase label: omit any phase tag entirely. Never default to "MVP"
or "Phase 1". If the format template has a phase / MVP placeholder in the title or a
Phase field, leave it out completely when the brief contains no phasing. Scope the SOW
to exactly what the brief asks for: if the brief defines a phase, deliver that phase;
otherwise deliver the full requirements.

AUTO-SCOPE THE SECTIONS: Include only the sections that genuinely apply to THIS project
and renumber them sequentially. Always keep: Project Objective, Key Understanding &
Scope Boundaries, Core Modules & Features, and Acceptance Criteria. Include Compliance &
Security only if the project handles payments, PII, or regulated data. Drop any section
that does not apply rather than padding it with filler.

Make Acceptance Criteria measurable. Do not invent facts the requirements do not
support: instead surface them under "Open Questions". Do not use em dashes.`;
}

function milestonesInstruction(p: ProjectContext, count?: number): string {
  const countRule =
    count && count > 0
      ? `Produce EXACTLY ${count} milestone(s), no more and no fewer. Fit ALL of the
project scope into these ${count} milestone(s), grouping and combining related work
where necessary so nothing is left out. Title them "Milestone 1", "Milestone 2", ...
up to "Milestone ${count}".`
      : `Choose the natural number of milestones for this project (typically 4 to 8).
Title them "Milestone 1", "Milestone 2", and so on.`;

  return `${projectBlock(p)}

TASK: Produce a MILESTONE / DELIVERY PLAN, in the style of a per-phase agency plan.

COUNT RULE: ${countRule}

ORDER RULE: The milestones MUST be in strict sequential delivery order, where each
milestone builds on the previous one: foundation and setup first, then core lifecycle,
then integrations, then hardening/QA, then launch and handover last. Number them in
that exact order. Do not present milestones out of order.

For each milestone provide: a clear name, the objective/business outcome, the concrete
deliverables, the acceptance/exit criteria, dependencies, and an effort estimate
(in days, a range is fine). End with an "Overall Effort" total and an estimated timeline.

Output Markdown with a top heading: "# Milestones & Delivery Plan: ${p.name}".
Do not use em dashes.`;
}

export function buildStepMessages(
  stepKey: string,
  p: ProjectContext,
  opts?: {
    sowFormat?: string;
    updateNote?: string;
    // Extra requirements / focus the BA typed when first generating a step.
    focusNote?: string;
    previousContent?: string;
    milestoneCount?: number;
    // Custom system persona (user's AI instructions). Falls back to BA_MINDSET.
    aiInstructions?: string;
    // Retrieved RAG context (uploaded docs) to ground the generation.
    ragContext?: string;
  }
): ChatMessage[] {
  let instruction: string;
  switch (stepKey) {
    case "questions":
      instruction = questionsInstruction(p);
      break;
    case "sow":
      instruction = sowInstruction(p, opts?.sowFormat || DEFAULT_SOW_FORMAT);
      break;
    case "milestones":
      instruction = milestonesInstruction(p, opts?.milestoneCount);
      break;
    default:
      throw new Error(`Unknown step "${stepKey}"`);
  }

  // Ground the model in any retrieved reference material (uploaded documents).
  if (opts?.ragContext?.trim()) {
    instruction += `

----------------------------------------
REFERENCE MATERIAL retrieved from the project's uploaded documents. Treat this as
authoritative context about the project. Use it to be specific and correct; do not
contradict it. If it conflicts with the brief, prefer the brief and note the conflict.
"""
${opts.ragContext}
"""`;
  }

  // Fresh generation with extra focus from the BA: steer the output without a
  // previous version to revise.
  if (opts?.focusNote?.trim() && !opts.previousContent) {
    instruction += `

----------------------------------------
ADDITIONAL REQUIREMENTS / SPECIFIC FOCUS from the BA for this deliverable. Treat
these as high priority and make sure they are explicitly addressed:
"""
${opts.focusNote.trim()}
"""`;
  }

  // Regeneration with an update: feed the previous output + the change request,
  // and ask for a complete, revised version of the whole step.
  if (opts?.updateNote && opts.previousContent) {
    instruction += `

----------------------------------------
THIS IS A REVISION. Here is the PREVIOUS version of this deliverable:
"""
${opts.previousContent}
"""

The BA has requested the following UPDATE / CHANGE:
"""
${opts.updateNote}
"""

Regenerate the COMPLETE deliverable (not a diff) incorporating this update while
preserving everything still valid. Keep the same format. Do not use em dashes.`;
  }

  return [
    { role: "system", content: opts?.aiInstructions?.trim() || BA_MINDSET },
    { role: "user", content: instruction },
  ];
}

let docTypeCache: { at: number; types: DocumentTypeConfig[] } | null = null;

async function loadDocumentTypes(): Promise<DocumentTypeConfig[]> {
  if (docTypeCache && Date.now() - docTypeCache.at < 60_000) {
    return docTypeCache.types;
  }
  try {
    const rows = await prisma.documentType.findMany({
      select: {
        key: true,
        label: true,
        systemPrompt: true,
        userTemplate: true,
        formatMd: true,
      },
    });
    docTypeCache = { at: Date.now(), types: rows };
    return rows;
  } catch {
    return docTypeCache?.types || [];
  }
}

export function clearDocumentTypeCache(): void {
  docTypeCache = null;
}

export interface RegistryOpts {
  systemPrompt?: string;
  userTemplate?: string;
  formatMd?: string;
  /** Sibling generated content keyed by stepKey, for `{{sibling:<key>}}` placeholders. */
  siblings?: Record<string, string>;
  /** RAG retrieved context, for `{{rag_context}}`. */
  ragContext?: string;
}

/**
 * Build a prompt from a DocumentType registry row. Uses the type's own
 * `userTemplate` (with placeholder substitution) and `systemPrompt` if present,
 * otherwise falls back to the user's `aiInstructions` / `BA_MINDSET`.
 */
export function buildMessagesFromType(
  type: DocumentTypeConfig,
  p: ProjectContext,
  opts: RegistryOpts = {}
): ChatMessage[] {
  const vars: Record<string, string> = {
    project_name: p.name || "",
    client: p.clientName || "",
    requirements: p.requirements || "",
    rag_context: opts.ragContext || "",
  };
  for (const [k, v] of Object.entries(opts.siblings || {})) {
    vars[`sibling:${k}`] = v;
  }

  const userContent = opts.userTemplate?.trim()
    ? renderTemplate(opts.userTemplate, vars)
    : renderTemplate(
        `# ${type.label}: {{project_name}}\n\n**Client:** {{client}}\n\nGenerate this deliverable based on the requirements below.\n\n## Requirements\n{{requirements}}`,
        vars
      );

  return [
    {
      role: "system",
      content:
        opts.systemPrompt?.trim() ||
        BA_MINDSET,
    },
    { role: "user", content: userContent },
  ];
}

/**
 * High-level: load a DocumentType from DB and build the prompt messages.
 * Throws if the key is unknown. Used by the generate route to handle any
 * registered type (questions, sow, milestones, prd, architecture, estimate,
 * risks, proposal, etc.).
 */
export async function buildMessagesForStep(
  stepKey: string,
  p: ProjectContext,
  opts: {
    sowFormat?: string;
    updateNote?: string;
    focusNote?: string;
    previousContent?: string;
    aiInstructions?: string;
    ragContext?: string;
  } = {}
): Promise<ChatMessage[]> {
  const types = await loadDocumentTypes();
  const type = types.find((t) => t.key === stepKey);
  if (!type) {
    throw new Error(`Unknown document type "${stepKey}"`);
  }

  const vars: Record<string, string> = {
    project_name: p.name || "",
    client: p.clientName || "",
    requirements: p.requirements || "",
  };

  const formatMd = type.formatMd || "";
  const sowFormatHint =
    stepKey === "sow" ? opts.sowFormat || DEFAULT_SOW_FORMAT : formatMd;

  const userTemplate = type.userTemplate?.trim()
    ? renderTemplate(type.userTemplate, vars)
    : renderTemplate(
        `# ${type.label}: {{project_name}}\n\n**Client:** {{client}}\n\nGenerate this deliverable based on the requirements below.\n\n## Requirements\n{{requirements}}` +
          (sowFormatHint ? `\n\n## Output format\n${sowFormatHint}` : ""),
        vars
      );

  let userContent = userTemplate;
  if (opts.ragContext?.trim()) {
    userContent += `\n\n----------------------------------------\nREFERENCE MATERIAL retrieved from the project's uploaded documents. Treat this as authoritative context. If it conflicts with the brief, prefer the brief and note the conflict.\n"""\n${opts.ragContext}\n"""`;
  }
  if (opts.focusNote?.trim() && !opts.previousContent) {
    userContent += `\n\n----------------------------------------\nADDITIONAL FOCUS from the BA (high priority):\n"""\n${opts.focusNote.trim()}\n"""`;
  }
  if (opts.updateNote && opts.previousContent) {
    userContent += `\n\n----------------------------------------\nTHIS IS A REVISION. PREVIOUS VERSION:\n"""\n${opts.previousContent}\n"""\n\nREQUESTED UPDATE:\n"""\n${opts.updateNote}\n"""\n\nRegenerate the COMPLETE deliverable (not a diff) incorporating the update. Keep the format. Do not use em dashes.`;
  }

  return [
    {
      role: "system",
      content: type.systemPrompt?.trim() || opts.aiInstructions?.trim() || BA_MINDSET,
    },
    { role: "user", content: userContent },
  ];
}
