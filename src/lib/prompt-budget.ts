// ─────────────────────────────────────────────────────────────────────────────
//  Prompt budgets.
//
//  Every source that feeds a prompt (a brief, a deliverable, a retrieved chunk,
//  a conversation turn) is unbounded in principle, and the provider bills for
//  the whole prompt on every request. So the assembly is budgeted rather than
//  concatenated, in characters: that is measurable without a tokeniser, and four
//  characters to a token is close enough to reason about.
// ─────────────────────────────────────────────────────────────────────────────

export const PROMPT_LIMITS = {
  brief: 4_000,
  /** All deliverables together, not each. */
  deliverables: 24_000,
  /** Retrieved chunks plus web research together. */
  reference: 16_000,
  /** All prior turns together. */
  history: 16_000,
  /** Prior turns considered before the character budget is applied. */
  historyTurns: 12,
  /**
   * The leading slice of a message used as the retrieval and web-search query.
   *
   * The request schema allows a 100 000 character message and the embeddings
   * model has a token limit far below that, so embedding the whole message
   * either errors or, with a local CPU model, takes minutes. A question's
   * subject is at the front of it.
   */
  query: 2_000,
} as const;

/**
 * Cut a string to a budget on a line boundary and say so.
 *
 * Saying so matters: a model given a silently truncated brief will confidently
 * answer as though it had the whole thing.
 */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const boundary = cut.lastIndexOf("\n");
  const kept = boundary > max * 0.5 ? cut.slice(0, boundary) : cut;
  return `${kept}\n\n[... truncated to fit the context window ...]`;
}

/**
 * Join labelled sections under one shared budget, in the order given.
 *
 * Sharing the budget is the point: capping each section on its own lets the
 * total grow with the number of sections, which is exactly how a project with
 * six generated deliverables built a prompt nobody had budgeted for.
 */
export function joinWithinBudget(
  sections: { header: string; body: string }[],
  budget: number,
  separator = "\n\n"
): string {
  const parts: string[] = [];
  let remaining = budget;

  for (const section of sections) {
    if (remaining <= section.header.length) break;
    parts.push(section.header + truncate(section.body, remaining - section.header.length));
    remaining -= section.header.length + section.body.length;
  }

  return parts.join(separator);
}
