"use client";

import { useEffect, useState } from "react";
import { PageLoader, SpinnerInline } from "@/components/LoadingSpinner";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings").then((r) => r.json()).then((d) => { if (d.ok) setSettings(d.data || {}); }).finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    setSaving(false);
    setFlash("Saved");
    setTimeout(() => setFlash(""), 1500);
  }

  if (loading) return <PageLoader message="Loading settings..." />;

  return (
    <main className="p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6"><i className="fa-solid fa-gear mr-2 text-violet-600"></i>Global Settings</h1>
        {flash && <p className="mb-4 text-sm text-emerald-600 font-medium"><i className="fa-solid fa-check mr-1"></i>{flash}</p>}

        <div className="max-w-2xl space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">App Defaults</h3>
            {[
              { key: "app_name", label: "App Name", placeholder: "BA SOW Maker" },
              { key: "default_provider", label: "Default Provider", placeholder: "e.g. openai" },
              { key: "default_model", label: "Default Model", placeholder: "e.g. gpt-4o" },
              { key: "ai_instructions", label: "Default AI Instructions", placeholder: "Global system prompt..." },
              { key: "sow_format", label: "Default SOW Format", placeholder: "Markdown template..." },
              { key: "brand_primary", label: "Primary Brand Color", placeholder: "#7c3aed" },
              { key: "brand_secondary", label: "Secondary Brand Color", placeholder: "#9333ea" },
              { key: "brand_accent", label: "Accent Brand Color", placeholder: "#06b6d4" },
              { key: "logo_url", label: "Default Logo URL", placeholder: "/logo.svg" },
              { key: "full_flow_enabled", label: "Full Flow Enabled", placeholder: "true" },
              { key: "web_search_enabled", label: "Web Search Enabled", placeholder: "false" },
              { key: "pdf_export_enabled", label: "PDF Export Enabled", placeholder: "false" },
            ].map(({ key, label, placeholder }) => (
              <label key={key} className="block">
                <span className="mb-1 block text-sm font-semibold text-slate-700">{label}</span>
                <input
                  value={settings[key] || ""}
                  onChange={(e) => setSettings((s) => ({ ...s, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
                />
              </label>
            ))}
          </div>

          <button onClick={save} disabled={saving} className="brand-btn rounded-lg px-6 py-3 text-sm font-bold disabled:opacity-50">
            {saving ? <span className="inline-flex items-center gap-2"><SpinnerInline /> Saving...</span> : <span><i className="fa-solid fa-floppy-disk mr-2"></i>Save Settings</span>}
          </button>
        </div>
    </main>
  );
}
