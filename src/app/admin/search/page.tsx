"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";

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
    <main className="p-8 overflow-y-auto">
        <PageHeader title="Search" />

        <div className="max-w-2xl space-y-6">
          <div className="rounded-lg border border-hair bg-white p-6 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">API Key Status</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-hair p-3">
                <p className="text-xs text-muted">Tavily API Key</p>
                <p className="text-sm font-semibold text-emerald-600">
                  <i className="fa-solid fa-circle-check mr-1"></i>Configured
                </p>
              </div>
              <div className="rounded-lg border border-hair p-3">
                <p className="text-xs text-muted">Brave API Key</p>
                <p className="text-sm font-semibold text-slate-400">
                  <i className="fa-solid fa-circle-xmark mr-1"></i>Not set
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400">API keys are set via environment variables (TAVILY_API_KEY, BRAVE_API_KEY).</p>
          </div>

          <div className="rounded-lg border border-hair bg-white p-6 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Configuration</h2>

            <div>
              <label className="block text-sm font-medium text-primary mb-1">Search Provider</label>
              <select
                value={settings.web_search_provider || "tavily"}
                onChange={(e) => setSettings({ ...settings, web_search_provider: e.target.value })}
                className="w-full rounded-lg border border-hair px-3 py-2 text-sm"
              >
                <option value="tavily">Tavily</option>
                <option value="brave">Brave Search</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-primary mb-1">Daily Search Limit (per user)</label>
              <input
                type="number"
                min="1"
                max="1000"
                value={settings.web_search_daily_limit || "50"}
                onChange={(e) => setSettings({ ...settings, web_search_daily_limit: e.target.value })}
                className="w-full rounded-lg border border-hair px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={save}
                disabled={saving}
                className="brand-btn rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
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
  );
}
