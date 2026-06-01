import type { ChatMessage } from "./ai";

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

You always include these three mandatory sections in any SOW: Out of Scope / Exclusions, Client Responsibilities, and Failure / Exception Workflows.

WRITING RULES (strict):
- Do NOT use em dashes (the long dash). Do NOT use en dashes either. Use a comma, a colon, or a normal hyphen between words instead.
- Output GitHub-flavored Markdown only. No preamble, no apologies, no "as an AI".
- Be specific, concrete, and professional.`;

// Default SOW structure, distilled from the reference SOWs. Stored in DB so the
// user can edit it; this constant is the fallback / seed.
export const DEFAULT_SOW_FORMAT = `# SOW: <Project Name>, <One-line positioning> (<Phase/MVP>)

## 1. Project Overview
- 2 to 4 sentence summary of what is being built and for whom.
- **Core Positioning:** what this is vs what it is NOT.
- **Key Differentiator:** the end-to-end value/automation that sets it apart.

## 2. Project Objectives
- Bulleted, outcome-oriented objectives (revenue, conversion, churn, scalability, ownership transfer, performance).

## 3. Detailed Scope, Inclusions
- **A. Technology Stack**
- **B. Authentication & Role System**
- **C. Public Pages (No Login Required)**
- **D. Authenticated / Member Pages**
- **E. Admin Pages**
- **F and beyond:** Key workflows (payments, integrations, notifications), each with explicit steps.

## 4. Out of Scope / Exclusions
- Explicitly list what is NOT included and the future phase each deferred item belongs to.

## 5. Client Responsibilities
- Content, legal documents, accounts/credentials, approvals, third-party setup the client must provide.

## 6. Assumptions & Dependencies
- Third-party API limitations and external dependencies (state them plainly to avoid disputes).

## 7. Risks & Mitigations
- Named risks (integration limits, provider dependencies, content/legal dependencies) with mitigations.

## 8. Failure / Exception Workflows
- What happens when a webhook fails, a bot fails, an email provider fails, or external input is invalid.

## 9. Acceptance Criteria
- Measurable, testable outcomes with explicit thresholds/timings.

## 10. Open Questions (must be resolved before sign-off)
- The remaining decisions that block sign-off.`;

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

Mandatory: include sections 4 (Out of Scope), 5 (Client Responsibilities) and 8
(Failure / Exception Workflows). Make Acceptance Criteria measurable. Do not invent
facts the requirements do not support: instead surface them under "Open Questions".
Do not use em dashes.`;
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
