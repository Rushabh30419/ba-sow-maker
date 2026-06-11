"use client";

import { useEffect, useRef, useState } from "react";
import { SpinnerInline, PageLoader } from "@/components/LoadingSpinner";

type Settings = {
  ai_instructions: string;
  app_name: string;
  logo_url: string;
  watermark_url: string;
  brand_primary: string;
  brand_secondary: string;
  brand_accent: string;
  sow_format: string;
};

const EMPTY: Settings = {
  ai_instructions: "",
  app_name: "",
  logo_url: "",
  watermark_url: "",
  brand_primary: "#7c3aed",
  brand_secondary: "#9333ea",
  brand_accent: "#06b6d4",
  sow_format: "",
};

export default function SettingsPage() {
  const [s, setS] = useState<Settings>(EMPTY);
  const [defaults, setDefaults] = useState<Settings>(EMPTY);
  const [flash, setFlash] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const watermarkRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        setS({ ...EMPTY, ...d.settings });
        setDefaults({ ...EMPTY, ...d.defaults });
      })
      .finally(() => setLoading(false));
  }, []);

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    setS((cur) => ({ ...cur, [key]: value }));
  }

  function onImageFile(file: File, key: "logo_url" | "watermark_url") {
    if (file.size > 1.5 * 1024 * 1024) {
      alert("Image must be under 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set(key, String(reader.result));
    reader.readAsDataURL(file);
  }

  async function save() {
    setSaving(true);
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    });
    // Re-apply brand colors live without a reload.
    const root = document.documentElement;
    root.style.setProperty("--brand-primary", s.brand_primary);
    root.style.setProperty("--brand-secondary", s.brand_secondary);
    root.style.setProperty("--brand-accent", s.brand_accent);
    setFlash("Saved");
    setTimeout(() => setFlash(""), 1500);
    setSaving(false);
  }

  if (loading) return <PageLoader message="Loading settings..." />;

  return (
    <main className="w-full min-h-screen bg-slate-100">
      <div className="w-full px-5 py-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <a href="/projects" className="inline-flex items-center gap-1 text-sm brand-text hover:underline">
            <i className="fa-solid fa-arrow-left mr-1"></i> Back to Projects
          </a>

          {/* ── Branding ───────────────────────────────────────────── */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="brand-gradient px-6 py-5">
              <h1 className="text-2xl font-bold text-white">
                <i className="fa-solid fa-palette mr-2"></i>Branding
              </h1>
              <p className="text-white/80 text-sm mt-1">
                Your logo, document header, watermark and colors are applied across the app and to every exported document.
              </p>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex items-center gap-5">
                {s.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.logo_url} alt="logo" className="h-16 w-16 rounded-xl border border-slate-200 object-contain p-1 bg-slate-50" />
                ) : (
                  <div className="h-16 w-16 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-slate-300">
                    <i className="fa-solid fa-image text-xl"></i>
                  </div>
                )}
                <div className="flex-1 space-y-2">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold text-slate-700">App name</span>
                    <input
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:outline-none"
                      value={s.app_name}
                      onChange={(e) => set("app_name", e.target.value)}
                    />
                  </label>
                  <div className="flex gap-2">
                    <input ref={logoRef} type="file" accept="image/*" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) onImageFile(f, "logo_url"); e.target.value=""; }} />
                    <button onClick={() => logoRef.current?.click()}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <i className="fa-solid fa-cloud-arrow-up mr-1"></i> Upload logo
                    </button>
                    {s.logo_url && (
                      <button onClick={() => set("logo_url", defaults.logo_url)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50">
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">Logo URL (or upload above)</span>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:outline-none"
                  value={s.logo_url.startsWith("data:") ? "(uploaded image)" : s.logo_url}
                  onChange={(e) => set("logo_url", e.target.value)}
                  disabled={s.logo_url.startsWith("data:")}
                  placeholder="/logo.svg or https://…"
                />
                <span className="mt-1 block text-xs text-slate-400">
                  This logo also appears as the header on every exported document.
                </span>
              </label>

              {/* ── Document backside watermark ─────────────────────── */}
              <div className="border-t border-slate-100 pt-6">
                <div className="flex items-center gap-5">
                  {s.watermark_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.watermark_url} alt="watermark" className="h-16 w-16 rounded-xl border border-slate-200 object-contain p-1 bg-slate-50" />
                  ) : (
                    <div className="h-16 w-16 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-slate-300">
                      <i className="fa-solid fa-stamp text-xl"></i>
                    </div>
                  )}
                  <div className="flex-1 space-y-2">
                    <div>
                      <span className="block text-sm font-semibold text-slate-700">Document backside watermark</span>
                      <span className="block text-xs text-slate-400">
                        Faint image floated behind every page of exported documents. Leave empty to use the bundled brand watermark.
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input ref={watermarkRef} type="file" accept="image/*" className="hidden"
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) onImageFile(f, "watermark_url"); e.target.value=""; }} />
                      <button onClick={() => watermarkRef.current?.click()}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        <i className="fa-solid fa-cloud-arrow-up mr-1"></i> Upload watermark
                      </button>
                      {s.watermark_url && (
                        <button onClick={() => set("watermark_url", "")}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50">
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                {([
                  ["brand_primary", "Primary"],
                  ["brand_secondary", "Secondary"],
                  ["brand_accent", "Accent"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span>
                    <div className="flex items-center gap-2">
                      <input type="color" value={s[key]} onChange={(e) => set(key, e.target.value)}
                        className="h-9 w-12 rounded border border-slate-300 cursor-pointer" />
                      <input value={s[key]} onChange={(e) => set(key, e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono focus:border-violet-500 focus:outline-none" />
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </section>

          {/* ── AI instructions ────────────────────────────────────── */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">
                <i className="fa-solid fa-robot mr-2 brand-text"></i> AI instructions
              </h2>
              <button onClick={() => set("ai_instructions", defaults.ai_instructions)}
                className="text-xs font-medium brand-text hover:underline">
                <i className="fa-solid fa-rotate-left mr-1"></i> Reset to default
              </button>
            </div>
            <div className="p-6">
              <p className="text-sm text-slate-500 mb-3">
                This is the persona/system prompt used for every generation and chat. Leave it as
                the default if you are not sure, customize it to match your voice and standards.
              </p>
              <textarea
                className="h-64 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-violet-500 focus:outline-none resize-y"
                value={s.ai_instructions}
                onChange={(e) => set("ai_instructions", e.target.value)}
              />
            </div>
          </section>

          {/* ── SOW format ─────────────────────────────────────────── */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">
                <i className="fa-solid fa-file-code mr-2 brand-text"></i> SOW format template
              </h2>
              <button onClick={() => set("sow_format", defaults.sow_format)}
                className="text-xs font-medium brand-text hover:underline">
                <i className="fa-solid fa-rotate-left mr-1"></i> Reset to default
              </button>
            </div>
            <div className="p-6">
              <textarea
                className="h-72 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs focus:border-violet-500 focus:outline-none resize-y"
                value={s.sow_format}
                onChange={(e) => set("sow_format", e.target.value)}
              />
            </div>
          </section>

          <div className="flex items-center gap-4 pb-10">
            <button onClick={save} disabled={saving} className="brand-btn rounded-lg px-6 py-3 text-sm font-bold">
              {saving ? (
                <span className="inline-flex items-center gap-2"><SpinnerInline /> Saving...</span>
              ) : (
                <span><i className="fa-solid fa-floppy-disk mr-2"></i>Save all settings</span>
              )}
            </button>
            {flash && (
              <span className="text-sm text-emerald-600 font-medium anim-fade-in">
                <i className="fa-solid fa-check mr-1"></i>{flash}
              </span>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
