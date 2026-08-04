"use client";

import { useEffect, useState } from "react";
import { PageLoader, SpinnerInline } from "@/components/LoadingSpinner";
import Link from "next/link";

const NAV_LINKS = [
  { href: "/admin", label: "Dashboard", icon: "fa-chart-line" },
  { href: "/admin/users", label: "Users", icon: "fa-users" },
  { href: "/admin/document-types", label: "Doc Types", icon: "fa-file-lines" },
  { href: "/admin/prompts", label: "Prompts", icon: "fa-robot" },
  { href: "/admin/pricing", label: "Pricing", icon: "fa-dollar-sign" },
  { href: "/admin/providers", label: "Providers", icon: "fa-microchip" },
  { href: "/admin/usage", label: "Usage Log", icon: "fa-table" },
  { href: "/admin/settings", label: "Settings", icon: "fa-gear" },
];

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
    <div className="flex w-full min-h-screen">
      <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="px-4 py-5 border-b border-slate-100"><Link href="/admin" className="text-lg font-bold text-ink"><i className="fa-solid fa-shield-halved mr-2 text-violet-600"></i>Admin</Link></div>
        <nav className="flex-1 p-2 space-y-0.5">
          {NAV_LINKS.map((n) => (<Link key={n.href} href={n.href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700 transition"><i className={`fa-solid ${n.icon} w-5 text-center text-slate-400`}></i>{n.label}</Link>))}
        </nav>
        <div className="p-3 border-t border-slate-100"><Link href="/projects" className="text-xs text-slate-500 hover:text-violet-600"><i className="fa-solid fa-arrow-left mr-1"></i> Back to app</Link></div>
      </aside>
      <main className="flex-1 p-8 overflow-y-auto">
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
    </div>
  );
}
