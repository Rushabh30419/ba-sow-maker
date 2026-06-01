"use client";

import { useEffect, useState } from "react";
import { SpinnerInline, PageLoader } from "@/components/LoadingSpinner";

export default function SettingsPage() {
  const [appNameVal, setAppNameVal] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [sowFormat, setSowFormat] = useState("");
  const [defaults, setDefaults] = useState<Record<string, string>>({});
  const [flash, setFlash] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        setAppNameVal(d.settings.app_name || "");
        setLogoUrl(d.settings.logo_url || "");
        setSowFormat(d.settings.sow_format || "");
        setDefaults(d.defaults || {});
      })
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_name: appNameVal, logo_url: logoUrl, sow_format: sowFormat }),
    });
    setFlash("Saved");
    setTimeout(() => setFlash(""), 1500);
    setSaving(false);
  }

  if (loading) return <PageLoader message="Loading settings..." />;

  return (
    <main className="w-full min-h-screen bg-slate-100">
      <div className="w-full px-5 py-8">
        <div className="max-w-2xl mx-auto">
          <a
            href="/"
            className="inline-flex items-center gap-1 text-sm text-violet-600 hover:text-violet-800 hover:underline mb-6"
          >
            <i className="fa-solid fa-arrow-left mr-1"></i> Back to Home
          </a>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-6 py-5">
              <h1 className="text-2xl font-bold text-white">
                <i className="fa-solid fa-gear mr-2"></i>Settings
              </h1>
              <p className="text-white/80 text-sm mt-1">Branding & SOW format</p>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex items-center gap-5">
                {logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt="logo"
                    className="h-16 w-16 rounded-xl border border-slate-200 object-contain p-1 bg-slate-50"
                  />
                )}
                <label className="block flex-1">
                  <span className="mb-1.5 block text-sm font-semibold text-slate-700">App name</span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition"
                    value={appNameVal}
                    onChange={(e) => setAppNameVal(e.target.value)}
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">Logo URL</span>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="/logo.svg or https://…"
                />
              </label>

              <label className="block">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-700">
                    <i className="fa-solid fa-file-code mr-1"></i> SOW format template (Markdown)
                  </span>
                  <button
                    onClick={() => setSowFormat(defaults.sow_format || "")}
                    className="text-xs font-medium text-violet-600 hover:underline"
                  >
                    <i className="fa-solid fa-rotate-left mr-1"></i> Reset to original
                  </button>
                </div>
                <textarea
                  className="h-72 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs focus:border-violet-500 focus:ring-2 focus:ring-violet-200 focus:outline-none transition resize-none"
                  value={sowFormat}
                  onChange={(e) => setSowFormat(e.target.value)}
                />
              </label>

              <div className="flex items-center gap-4 pt-2">
                <button
                  onClick={save}
                  disabled={saving}
                  className="rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 px-6 py-3 text-sm font-bold text-white hover:shadow-lg transition-all disabled:opacity-50"
                >
                  {saving ? (
                    <span className="inline-flex items-center gap-2">
                      <SpinnerInline /> Saving...
                    </span>
                  ) : (
                    <span>
                      <i className="fa-solid fa-floppy-disk mr-2"></i>Save settings
                    </span>
                  )}
                </button>
                <span className="text-sm text-emerald-600 font-medium anim-fade-in">
                  {flash && <span><i className="fa-solid fa-check mr-1"></i>{flash}</span>}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
