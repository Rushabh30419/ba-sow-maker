// Placeholder keys allow colons and dots so namespaced references such as
// {{sibling:sow}} resolve; \w alone silently left them in the rendered output.
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{([\w:.-]+)\}\}/g, (_, key: string) => vars[key] || "");
}
