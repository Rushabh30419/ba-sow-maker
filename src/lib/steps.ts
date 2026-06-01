// The ordered wizard steps. Shared between the API and the UI so the
// "click Next between steps" flow stays consistent.

export interface StepDef {
  key: string;
  label: string;
  blurb: string;
}

export const STEPS: StepDef[] = [
  {
    key: "questions",
    label: "Technical Questions",
    blurb:
      "The important technical questions a developer must get answered before building.",
  },
  {
    key: "sow",
    label: "Statement of Work",
    blurb:
      "Full SOW in the original format: scope, exclusions, client responsibilities, risks, acceptance criteria.",
  },
  {
    key: "milestones",
    label: "Milestones",
    blurb:
      "Phased delivery plan with deliverables, exit criteria, dependencies and effort estimates.",
  },
];

export const STEP_KEYS = STEPS.map((s) => s.key);

export function isValidStep(key: string): boolean {
  return STEP_KEYS.includes(key);
}
