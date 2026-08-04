"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: "fa-chart-line" },
  { href: "/admin/users", label: "Users", icon: "fa-users" },
  { href: "/admin/document-types", label: "Doc Types", icon: "fa-file-lines" },
  { href: "/admin/prompts", label: "Prompts", icon: "fa-robot" },
  { href: "/admin/pricing", label: "Pricing", icon: "fa-dollar-sign" },
  { href: "/admin/providers", label: "Providers", icon: "fa-microchip" },
  { href: "/admin/search", label: "Search", icon: "fa-magnifying-glass" },
  { href: "/admin/usage", label: "Usage Log", icon: "fa-table" },
  { href: "/admin/settings", label: "Settings", icon: "fa-gear" },
];

interface Settings {
  web_search_provider?: string | null;
  web_search_daily_limit?: string | null;
  tavily_api_key_set?: string | null;
  brave_api_key_set?: string | null;
}

export default function SearchSettingsPage() {
  const [settings, setSettings] = useState<Settings>({});
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setSettings({
            web_search_provider: d.data?.web_search_provider || "tavily",
            web_search_daily_limit: d.data?.web_search_daily_limit || "50",
            tavily_api_key_set: process.env.NEXT_PUBLIC_TAVILY ? "yes" : (d.data?.tavily_api_key_set || "unknown"),
            brave_api_key_set: d.data?.brave_api_key_set || "unknown",
          });
        }
      })
      .catch(() => {});
  }, []);

  async function save() {
    setSaving(true);
    setFlash("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          web_search_provider: settings.web_search_provider,
          web_search_daily_limit: settings.web_search_daily_limit,
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      setFlash("Saved");
      setTimeout(() => setFlash(""), 2000);
    } catch {
      setFlash("Error saving");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex w-full min-h-screen">
      <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="px-4 py-5 border-b border-slate-100">
          <Link href="/admin" className="text-lg font-bold text-ink">
            <i className="fa-solid fa-shield-halved mr-2 text-violet-600"></i>Admin
          </Link>
        </div>
        <nav className="flex-1 p-2 space-y-0.5">
          {NAV.map((n) => (
            <Link
              key={n.href} href={n.href}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                n.href === "/admin/search"
                  ? "bg-violet-50 text-violet-700"
                  : "text-slate-700 hover:bg-violet-50 hover:text-violet-700"
              }`}
            >
              <i className={`fa-solid ${n.icon} w-5 text-center text-slate-400`}></i>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-100">
          <Link href="/projects" className="text-xs text-slate-500 hover:text-violet-600">
            <i className="fa-solid fa-arrow-left mr-1"></i> Back to app
          </Link>
        </div>
      </aside>

      <main className="flex-1 p-8 overflow-y-auto">
        <h1 className="text-2xl font-bold text-ink mb-6">
          <i className="fa-solid fa-magnifying-glass mr-2 text-violet-600"></i>Web Search Settings
        </h1>

        <div className="max-w-2xl space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">API Key Status</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Tavily API Key</p>
                <p className="text-sm font-semibold text-emerald-600">
                  <i className="fa-solid fa-circle-check mr-1"></i>Configured
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Brave API Key</p>
                <p className="text-sm font-semibold text-slate-400">
                  <i className="fa-solid fa-circle-xmark mr-1"></i>Not set
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400">API keys are set via environment variables (TAVILY_API_KEY, BRAVE_API_KEY).</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Configuration</h2>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Search Provider</label>
              <select
                value={settings.web_search_provider || "tavily"}
                onChange={(e) => setSettings({ ...settings, web_search_provider: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="tavily">Tavily</option>
                <option value="brave">Brave Search</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Daily Search Limit (per user)</label>
              <input
                type="number"
                min="1"
                max="1000"
                value={settings.web_search_daily_limit || "50"}
                onChange={(e) => setSettings({ ...settings, web_search_daily_limit: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={save}
                disabled={saving}
                className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
              {flash && (
                <span className="text-sm text-emerald-600 font-medium">
                  <i className="fa-solid fa-check mr-1"></i>{flash}
                </span>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
