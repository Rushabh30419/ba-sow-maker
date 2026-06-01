"use client";

import { useMemo, useState } from "react";

interface Q {
  id: string;
  section: string;
  text: string;
  why?: string;
}

// Parse the technical-questions Markdown into selectable items.
function parseQuestions(md: string): Q[] {
  const lines = (md || "").replace(/\r\n/g, "\n").split("\n");
  const out: Q[] = [];
  let section = "General";
  let n = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#\s/.test(line)) continue; // top title
    const h = /^#{2,6}\s+(.*)$/.exec(line);
    if (h) {
      section = h[1].trim();
      continue;
    }
    const q = /^\d+[.)]\s+(.*)$/.exec(line);
    if (q) {
      out.push({ id: `q${n++}`, section, text: q[1].trim() });
      continue;
    }
    const why = /^(?:Why:|→\s*|>\s*Why:)\s*(.*)$/i.exec(line);
    if (why && out.length) {
      const last = out[out.length - 1];
      last.why = (last.why ? last.why + " " : "") + why[1].trim();
    }
  }
  return out;
}

export default function QuestionsView({ content }: { content: string }) {
  const questions = useMemo(() => parseQuestions(content), [content]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState("");

  // Group by section, preserving order.
  const grouped = useMemo(() => {
    const map = new Map<string, Q[]>();
    for (const q of questions) {
      if (!map.has(q.section)) map.set(q.section, []);
      map.get(q.section)!.push(q);
    }
    return Array.from(map.entries());
  }, [questions]);

  const selectedCount = Object.values(selected).filter(Boolean).length;

  function toggle(id: string) {
    setSelected((s) => ({ ...s, [id]: !s[id] }));
  }
  function setAll(v: boolean) {
    const next: Record<string, boolean> = {};
    if (v) questions.forEach((q) => (next[q.id] = true));
    setSelected(next);
  }
  function flash(msg: string) {
    setCopied(msg);
    setTimeout(() => setCopied(""), 1500);
  }
  function copyText(text: string, msg: string) {
    navigator.clipboard.writeText(text).then(() => flash(msg));
  }
  function copyOne(q: Q) {
    copyText(q.why ? `${q.text}\n(${q.why})` : q.text, "Copied question");
  }
  function copySelected() {
    const chosen = questions.filter((q) => selected[q.id]);
    if (!chosen.length) return;
    const text = chosen
      .map((q, i) => `${i + 1}. ${q.text}${q.why ? `\n   Why: ${q.why}` : ""}`)
      .join("\n\n");
    copyText(text, `Copied ${chosen.length} question(s)`);
  }

  // Fallback: if parsing found nothing, show raw text so nothing is hidden.
  if (questions.length === 0) {
    return (
      <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
        {content}
      </pre>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setAll(true)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
        >
          Select all
        </button>
        <button
          onClick={() => setAll(false)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
        >
          Clear
        </button>
        <button
          onClick={copySelected}
          disabled={selectedCount === 0}
          className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-dark disabled:opacity-50"
        >
          Copy selected ({selectedCount})
        </button>
        <span className="text-xs text-emerald-600">{copied}</span>
      </div>

      <div className="space-y-6">
        {grouped.map(([section, qs]) => (
          <div key={section}>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-brand-dark">
              {section}
            </h3>
            <ul className="space-y-2">
              {qs.map((q) => {
                const isSel = !!selected[q.id];
                return (
                  <li
                    key={q.id}
                    className={`group flex gap-3 rounded-lg border p-3 transition ${
                      isSel ? "border-brand bg-brand/5" : "border-slate-200 bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSel}
                      onChange={() => toggle(q.id)}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#4338ca]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink">{q.text}</p>
                      {q.why && (
                        <p className="mt-1 text-xs italic text-slate-500">{q.why}</p>
                      )}
                    </div>
                    <button
                      onClick={() => copyOne(q)}
                      className="shrink-0 self-start rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-500 opacity-0 transition group-hover:opacity-100 hover:bg-slate-50"
                    >
                      Copy
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
