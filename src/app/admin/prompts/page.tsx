"use client";

import { useEffect, useState } from "react";
import { PageLoader } from "@/components/LoadingSpinner";

interface PromptData {
  key: string; label: string;
  systemPrompt: string | null; userTemplate: string | null; formatMd: string | null;
}

export default function AdminPromptsPage() {
  const [prompts, setPrompts] = useState<PromptData[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [field, setField] = useState<string>("systemPrompt");
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    fetch("/api/admin/prompts").then((r) => r.json()).then((d) => { if (d.ok) setPrompts(d.data); }).finally(() => setLoading(false));
  }, []);

  function startEdit(p: PromptData, f: string) {
    setEditing(p.key);
    setField(f);
    setValue((p as unknown as Record<string, unknown>)[f] as string || "");
  }

  async function save() {
    if (!editing) return;
    setSaving(true);
    const res = await fetch("/api/admin/prompts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentTypeKey: editing, field, newValue: value }),
    });
    setSaving(false);
    if (res.ok) {
      setFlash("Saved");
      setTimeout(() => setFlash(""), 1500);
      setEditing(null);
      const d = await (await fetch("/api/admin/prompts")).json();
      if (d.ok) setPrompts(d.data);
    }
  }

  if (loading) return <PageLoader message="Loading prompts..." />;

  return (
    <main className="p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6"><i className="fa-solid fa-robot mr-2 text-violet-600"></i>Prompts</h1>
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}

        {editing ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 mb-6">
            <div className="flex items-center gap-3 mb-3">
              <h3 className="font-bold text-ink">Editing: {editing} / {field}</h3>
              <div className="flex gap-2 ml-auto">
                <button onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50">Cancel</button>
                <button onClick={save} disabled={saving} className="brand-btn rounded-lg px-4 py-1.5 text-xs font-bold disabled:opacity-50">
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
            <select value={field} onChange={(e) => { setField(e.target.value); const p = prompts.find((x) => x.key === editing); if (p) setValue((p as unknown as Record<string, unknown>)[e.target.value] as string || ""); }}
              className="mb-3 rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="systemPrompt">System Prompt</option>
              <option value="userTemplate">User Template</option>
              <option value="formatMd">Format (Markdown)</option>
            </select>
            <textarea value={value} onChange={(e) => setValue(e.target.value)}
              className="w-full h-96 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-violet-500 focus:outline-none resize-y" />
          </div>
        ) : null}

        <div className="space-y-3">
          {prompts.map((p) => (
            <div key={p.key} className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-ink mb-2">{p.label} <code className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded ml-2">{p.key}</code></h3>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => startEdit(p, "systemPrompt")} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50">
                  <i className="fa-solid fa-brain mr-1"></i> System Prompt {p.systemPrompt ? "✓" : "(empty)"}
                </button>
                <button onClick={() => startEdit(p, "userTemplate")} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50">
                  <i className="fa-solid fa-file-code mr-1"></i> User Template {p.userTemplate ? "✓" : "(empty)"}
                </button>
                <button onClick={() => startEdit(p, "formatMd")} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50">
                  <i className="fa-solid fa-list mr-1"></i> Format MD {p.formatMd ? "✓" : "(empty)"}
                </button>
              </div>
            </div>
          ))}
        </div>
    </main>
  );
}
