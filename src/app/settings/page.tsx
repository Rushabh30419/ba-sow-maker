"use client";

import { useEffect, useState } from "react";

export default function SettingsPage() {
  const [appNameVal, setAppNameVal] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [sowFormat, setSowFormat] = useState("");
  const [defaults, setDefaults] = useState<Record<string, string>>({});
  const [flash, setFlash] = useState("");
  const [loading, setLoading] = useState(true);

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
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_name: appNameVal,
        logo_url: logoUrl,
        sow_format: sowFormat,
      }),
    });
    setFlash("Saved");
    setTimeout(() => setFlash(""), 1500);
  }

  if (loading)
    return <main className="mx-auto max-w-3xl px-5 py-10 text-slate-500">Loading…</main>;

  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <a href="/" className="text-sm text-brand hover:underline">← Back</a>
      <h1 className="mb-1 mt-3 text-2xl font-bold">Branding &amp; SOW Format</h1>
      <p className="mb-6 text-sm text-slate-500">
        Customize the logo and the SOW format. Leave the format as-is to keep the
        original structure derived from the reference SOWs.
      </p>

      <div className="space-y-5">
        <div className="flex items-center gap-4">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="logo" className="h-12 w-12 rounded border border-slate-200 object-contain" />
          )}
          <label className="block flex-1">
            <span className="mb-1 block text-sm font-medium">App name</span>
            <input
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              value={appNameVal}
              onChange={(e) => setAppNameVal(e.target.value)}
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Logo URL</span>
          <input
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="/logo.svg or https://…"
          />
        </label>

        <label className="block">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-sm font-medium">SOW format template (Markdown)</span>
            <button
              onClick={() => setSowFormat(defaults.sow_format || "")}
              className="text-xs text-brand hover:underline"
            >
              Reset to original
            </button>
          </div>
          <textarea
            className="h-96 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
            value={sowFormat}
            onChange={(e) => setSowFormat(e.target.value)}
          />
        </label>

        <div className="flex items-center gap-3">
          <button
            onClick={save}
            className="rounded-md bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-dark"
          >
            Save settings
          </button>
          <span className="text-xs text-emerald-600">{flash}</span>
        </div>
      </div>
    </main>
  );
}
