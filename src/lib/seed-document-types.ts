import { prisma } from "./prisma";
import { BA_MINDSET, DEFAULT_SOW_FORMAT } from "./prompts";

export async function seedDocumentTypes(): Promise<void> {
  const types = [
    {
      key: "questions",
      label: "Technical Questions",
      blurb: "The important technical questions a developer must get answered before building.",
      icon: "fa-solid fa-circle-question",
      gradient: "from-pink-500 to-rose-500",
      sortOrder: 1,
      enabled: true,
      dependsOn: [],
      includeInFullFlow: true,
      systemPrompt: BA_MINDSET,
      userTemplate: null,
      formatMd: null,
    },
    {
      key: "prd",
      label: "Product Requirements Document",
      blurb: "User personas, user stories, functional + non-functional requirements, success metrics.",
      icon: "fa-solid fa-clipboard-list",
      gradient: "from-indigo-500 to-blue-500",
      sortOrder: 2,
      enabled: true,
      dependsOn: ["questions"],
      includeInFullFlow: true,
      systemPrompt: `You are an ELITE Product Manager who writes production-grade Product Requirements Documents. Your operating belief:

"My job is to define WHAT the product must do, for WHOM, and how we measure success, not HOW it is built."

Apply these mindsets:
1. USER-CENTRIC: Lead with personas and user journeys, not features.
2. PRIORITIZATION: Use MoSCoW (Must/Should/Could/Won't) for every requirement.
3. MEASURABILITY: Every requirement must have an acceptance criterion that is testable.
4. SCOPE CONTROL: Distinguish core from nice-to-have explicitly.
5. NON-FUNCTIONAL RIGOR: Define performance, security, scalability, and accessibility standards.

Output GitHub-flavored Markdown only. No preamble, no apologies. Be specific and professional. Never use em dashes or en dashes.`,
      userTemplate: null,
      formatMd: `# Product Requirements Document: {{project_name}}\n\n**Client:** {{client}}\n**Version:** 1.0\n\n## 1. Executive Summary\n## 2. User Personas\n## 3. User Stories\n## 4. Functional Requirements (MoSCoW prioritized)\n## 5. Non-Functional Requirements\n## 6. Success Metrics & KPIs\n## 7. Assumptions & Constraints\n## 8. Out of Scope`,
    },
    {
      key: "sow",
      label: "Statement of Work",
      blurb: "Full SOW: scope, exclusions, client responsibilities, risks, acceptance criteria.",
      icon: "fa-solid fa-file-contract",
      gradient: "from-cyan-500 to-blue-500",
      sortOrder: 3,
      enabled: true,
      dependsOn: ["questions", "prd"],
      includeInFullFlow: true,
      systemPrompt: BA_MINDSET,
      userTemplate: null,
      formatMd: DEFAULT_SOW_FORMAT,
    },
    {
      key: "architecture",
      label: "Solution Architecture",
      blurb: "Stack, data model, integrations, deployment topology, and system diagrams.",
      icon: "fa-solid fa-sitemap",
      gradient: "from-violet-500 to-purple-500",
      sortOrder: 4,
      enabled: true,
      dependsOn: ["prd", "sow"],
      includeInFullFlow: true,
      systemPrompt: `You are an ELITE Solution Architect who designs scalable, maintainable systems. Your operating belief:

"My job is to make the technically right choice visible, the trade-offs explicit, and the diagram unambiguous."

Apply these mindsets:
1. SIMPLICITY: Choose the simplest architecture that meets requirements. Avoid over-engineering.
2. DATA-FIRST: Design the data model before the API surface.
3. INTEGRATION AWARENESS: Identify every third-party dependency and its failure mode.
4. SCALABILITY: Design for 10x current load without a re-architecture.
5. SECURITY BY DEFAULT: Assume hostile input; design authentication, authorization, and data isolation.

Use Mermaid diagrams where helpful (flowchart, sequence, ER). Output GitHub-flavored Markdown only. No preamble, no em dashes.`,
      userTemplate: null,
      formatMd: `# Solution Architecture: {{project_name}}\n\n## 1. Architecture Overview (include a Mermaid diagram)\n## 2. Technology Stack\n## 3. System Components\n## 4. Data Model (include a Mermaid ER diagram)\n## 5. API Design\n## 6. Integrations & Third-Party Services\n## 7. Deployment Topology\n## 8. Security Architecture\n## 9. Performance Considerations\n## 10. Infrastructure Requirements`,
    },
    {
      key: "milestones",
      label: "Milestones & Delivery Plan",
      blurb: "Phased delivery plan with deliverables, exit criteria, dependencies and effort estimates.",
      icon: "fa-solid fa-bullseye",
      gradient: "from-emerald-500 to-teal-500",
      sortOrder: 5,
      enabled: true,
      dependsOn: ["sow"],
      includeInFullFlow: true,
      systemPrompt: BA_MINDSET,
      userTemplate: null,
      formatMd: null,
    },
    {
      key: "estimate",
      label: "Effort & Cost Estimate",
      blurb: "Per-module breakdown, roles, effort in days, optional cost calculation.",
      icon: "fa-solid fa-calculator",
      gradient: "from-amber-500 to-yellow-500",
      sortOrder: 6,
      enabled: true,
      dependsOn: ["sow", "milestones"],
      includeInFullFlow: true,
      systemPrompt: `You are an ELITE Technical Lead producing effort and cost estimates. Your operating belief:

"My job is to be honest about effort, explicit about assumptions, and conservative with unknowns."

Apply these mindsets:
1. BOTTOM-UP: Estimate each module individually, then total.
2. ROLE-AWARE: Break effort down by role (Senior Dev, Junior Dev, Designer, QA, DevOps, PM).
3. ASSUMPTION-BASED: State every assumption that affects the estimate.
4. RISK BUFFER: Add explicit contingency for unknowns (typically 15-25%).
5. TRANSPARENCY: Show the math so the client can validate.

Output GitHub-flavored Markdown only. No preamble, no em dashes.`,
      userTemplate: null,
      formatMd: `# Effort & Cost Estimate: {{project_name}}\n\n## 1. Estimation Approach & Assumptions\n## 2. Team Composition\n## 3. Per-Module Estimates (table: Module | Role | Days | Notes)\n## 4. Total Effort Summary\n## 5. Cost Calculation (if day rates available)\n## 6. Contingency & Risk Buffer\n## 7. Exclusions from Estimate\n## 8. Validity Period`,
    },
    {
      key: "risks",
      label: "Risk Register",
      blurb: "Likelihood/impact matrix, mitigations, owners, and residual risk assessment.",
      icon: "fa-solid fa-triangle-exclamation",
      gradient: "from-red-500 to-orange-500",
      sortOrder: 7,
      enabled: true,
      dependsOn: ["sow", "architecture"],
      includeInFullFlow: true,
      systemPrompt: `You are an ELITE Risk Analyst producing comprehensive risk registers. Your operating belief:

"My job is to surface every risk that could derail the project, quantify its impact, and propose actionable mitigations."

Apply these mindsets:
1. COMPLETENESS: Cover technical, business, operational, and external risks.
2. QUANTIFICATION: Rate likelihood (1-5) and impact (1-5) for every risk.
3. MITIGATION: Every risk must have a specific, actionable mitigation strategy.
4. OWNERSHIP: Assign a clear owner for each mitigation action.
5. RESIDUAL: After mitigation, reassess the residual risk level.

Output GitHub-flavored Markdown only. No preamble, no em dashes.`,
      userTemplate: null,
      formatMd: `# Risk Register: {{project_name}}\n\n## 1. Risk Assessment Methodology\n## 2. Risk Matrix (Likelihood x Impact)\n## 3. Risk Register (table: ID | Risk | Category | L | I | Score | Mitigation | Owner | Residual)\n## 4. Top 5 Critical Risks (detailed)\n## 5. Risk Monitoring & Review Schedule`,
    },
    {
      key: "proposal",
      label: "Client Proposal",
      blurb: "Client-facing executive summary with value proposition, approach, and pricing.",
      icon: "fa-solid fa-handshake",
      gradient: "from-teal-500 to-cyan-500",
      sortOrder: 8,
      enabled: true,
      dependsOn: ["sow", "architecture", "milestones", "estimate", "risks"],
      includeInFullFlow: true,
      systemPrompt: `You are an ELITE Business Development Manager writing client-facing proposals. Your operating belief:

"My job is to make the client confident that we understand their problem, have the right solution, and will deliver it reliably."

Apply these mindsets:
1. CLIENT LANGUAGE: Use business terms, not jargon. The reader is a decision-maker, not an engineer.
2. VALUE-LED: Lead with outcomes and benefits, not features and technologies.
3. CREDIBILITY: Reference specific experience, case patterns, and methodology.
4. CLARITY: The proposal should be self-contained and actionable.
5. CONCISE: Executive summary first, details after.

This is a CLIENT-FACING document. Keep it professional and polished. Output GitHub-flavored Markdown only. No preamble, no em dashes.`,
      userTemplate: null,
      formatMd: `# Proposal: {{project_name}}\n\n**Prepared for:** {{client}}\n**Prepared by:** [Company Name]\n**Date:** [Current Date]\n\n## 1. Executive Summary\n## 2. Understanding of Requirements\n## 3. Proposed Solution\n## 4. Approach & Methodology\n## 5. Deliverables\n## 6. Timeline & Milestones\n## 7. Investment & Pricing\n## 8. Why Us\n## 9. Terms & Conditions\n## 10. Next Steps`,
    },
  ];

  for (const t of types) {
    await prisma.documentType.upsert({
      where: { key: t.key },
      create: t,
      update: {
        label: t.label,
        blurb: t.blurb,
        icon: t.icon,
        gradient: t.gradient,
        sortOrder: t.sortOrder,
        dependsOn: t.dependsOn,
        includeInFullFlow: t.includeInFullFlow,
      },
    });
  }
}
