"use client";

import { useEffect, useRef, useState } from "react";
import { SpinnerInline, PageLoader } from "@/components/LoadingSpinner";
import ProfileCard from "@/components/ProfileCard";
import Link from "next/link";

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

const PRESETS: { name: string; primary: string; secondary: string; accent: string }[] = [
  { name: "Violet + Cyan",   primary: "#7c3aed", secondary: "#9333ea", accent: "#06b6d4" },
  { name: "Indigo + Pink",   primary: "#4f46e5", secondary: "#ec4899", accent: "#f59e0b" },
  { name: "Emerald + Teal",  primary: "#059669", secondary: "#0d9488", accent: "#f97316" },
  { name: "Slate + Sky",     primary: "#0f172a", secondary: "#334155", accent: "#0ea5e9" },
  { name: "Amber + Red",     primary: "#f59e0b", secondary: "#ef4444", accent: "#8b5cf6" },
];

export default function SettingsPage() {
  const [s, setS] = useState<Settings>(EMPTY);
  const [defaults, setDefaults] = useState<Settings>(EMPTY);
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dragLogo, setDragLogo] = useState(false);
  const [dragWm, setDragWm] = useState(false);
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
    // Inline rather than alert(): a modal dialog blocks the browser and cannot
    // be styled, read by the page, or dismissed by a screen reader user in the
    // same flow as the rest of the form.
    if (file.size > 1.5 * 1024 * 1024) {
      setError("That image is over 1.5 MB. Choose a smaller one.");
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => set(key, String(reader.result));
    reader.readAsDataURL(file);
  }

  async function save() {
    setSaving(true);
    setError("");
    // The response used to be ignored entirely, so a rejected colour or an
    // oversized logo still reported "Saved" and the user lost their edit
    // without being told.
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Could not save your settings.");
      setSaving(false);
      return;
    }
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
    <main className="w-full min-h-[calc(100vh-64px)]">
      <div className="w-full px-5 py-8 sm:py-10">
        <div className="max-w-3xl mx-auto space-y-6 anim-slide-up">
          {/* Back link */}
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-[var(--brand-secondary)] transition group"
          >
            <i className="fa-solid fa-arrow-left text-xs group-hover:-translate-x-0.5 transition-transform"></i>
            Back to Projects
          </Link>

          {/* Hero header */}
          <div className="card overflow-hidden">
            <div className="hero-dark relative px-6 py-7 sm:px-8 sm:py-8">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 shrink-0 rounded-lg bg-white/10 backdrop-blur border border-white/15 flex items-center justify-center text-white text-xl shadow-lg">
                  <i className="fa-solid fa-sliders"></i>
                </div>
                <div className="flex-1">
                  <h1 className="text-2xl sm:text-3xl font-semibold text-white">Workspace Settings</h1>
                  <p className="text-white/75 text-sm mt-1.5 max-w-xl">
                    Branding, AI persona and SOW format. Applied across the app and to every exported document.
                  </p>
                </div>
                {error && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--danger)]/5 px-3 py-1.5 text-xs font-semibold text-[var(--danger)]" role="alert">
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                    {error}
                  </span>
                )}
            {flash && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-300/30 text-emerald-50 text-xs font-semibold px-3 py-1.5 anim-fade-in">
                    <i className="fa-solid fa-check"></i>{flash}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ── Your account ─────────────────────────────────────── */}
          <ProfileCard />

          {/* ── Branding ─────────────────────────────────────────── */}
          <section className="card overflow-hidden">
            <header className="px-6 py-4 border-b border-hair flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-lg flex items-center justify-center text-white shadow bg-[var(--brand-secondary)]">
                <i className="fa-solid fa-palette text-sm"></i>
              </span>
              <div className="flex-1">
                <h2 className="text-base font-semibold text-primary">Branding</h2>
                <p className="text-xs text-muted">Logo, watermark and brand colors.</p>
              </div>
            </header>

            <div className="p-6 space-y-6">
              {/* App name + logo */}
              <div className="flex items-start gap-5">
                {s.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={s.logo_url}
                    alt="logo"
                    className="h-20 w-20 rounded-lg border border-hair object-contain p-1.5 bg-paper shadow-sm"
                  />
                ) : (
                  <div className="h-20 w-20 rounded-lg border-2 border-dashed border-hair flex items-center justify-center text-muted bg-paper">
                    <i className="fa-solid fa-image text-2xl"></i>
                  </div>
                )}
                <div className="flex-1 space-y-3">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold text-primary">App name</span>
                    <input
                      className="input-base"
                      value={s.app_name}
                      onChange={(e) => set("app_name", e.target.value)}
                      placeholder="BA SOW Maker"
                    />
                  </label>
                  <div
                    className={`drop-zone !py-4 cursor-pointer ${dragLogo ? "is-drag" : ""}`}
                    onDragOver={(e) => { e.preventDefault(); setDragLogo(true); }}
                    onDragLeave={() => setDragLogo(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragLogo(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) onImageFile(f, "logo_url");
                    }}
                    onClick={() => logoRef.current?.click()}
                  >
                    <input
                      ref={logoRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onImageFile(f, "logo_url");
                        e.target.value = "";
                      }}
                    />
                    <i className="fa-solid fa-cloud-arrow-up text-[var(--brand-secondary)]"></i>
                    <span className="text-sm font-semibold text-primary">
                      {dragLogo ? "Drop to upload" : "Upload logo (drag or click)"}
                    </span>
                    <span className="text-xs text-muted">PNG, JPG or SVG · max 1.5 MB</span>
                  </div>
                  {s.logo_url && (
                    <button
                      onClick={() => set("logo_url", defaults.logo_url)}
                      className="text-xs font-semibold text-muted hover:text-[var(--danger)] transition"
                    >
                      <i className="fa-solid fa-rotate-left mr-1"></i> Reset to default
                    </button>
                  )}
                </div>
              </div>

              {/* Logo URL */}
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-primary">
                  Logo URL <span className="text-muted font-normal">(or upload above)</span>
                </span>
                <input
                  className="input-base font-mono text-xs"
                  value={s.logo_url.startsWith("data:") ? "(uploaded image)" : s.logo_url}
                  onChange={(e) => set("logo_url", e.target.value)}
                  disabled={s.logo_url.startsWith("data:")}
                  placeholder="/logo.svg or https://…"
                />
                <span className="mt-1.5 block text-xs text-muted">
                  <i className="fa-solid fa-circle-info text-muted mr-1"></i>
                  This logo also appears as the header on every exported document.
                </span>
              </label>

              {/* Watermark */}
              <div className="border-t border-hair pt-6">
                <div className="flex items-start gap-5">
                  {s.watermark_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={s.watermark_url}
                      alt="watermark"
                      className="h-20 w-20 rounded-lg border border-hair object-contain p-1.5 bg-paper shadow-sm"
                    />
                  ) : (
                    <div className="h-20 w-20 rounded-lg border-2 border-dashed border-hair flex items-center justify-center text-muted bg-paper">
                      <i className="fa-solid fa-stamp text-2xl"></i>
                    </div>
                  )}
                  <div className="flex-1 space-y-3">
                    <div>
                      <span className="block text-sm font-semibold text-primary">Document backside watermark</span>
                      <span className="block text-xs text-muted">
                        Faint image floated behind every page of exported documents. Leave empty to use the bundled brand watermark.
                      </span>
                    </div>
                    <div
                      className={`drop-zone !py-4 cursor-pointer ${dragWm ? "is-drag" : ""}`}
                      onDragOver={(e) => { e.preventDefault(); setDragWm(true); }}
                      onDragLeave={() => setDragWm(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragWm(false);
                        const f = e.dataTransfer.files?.[0];
                        if (f) onImageFile(f, "watermark_url");
                      }}
                      onClick={() => watermarkRef.current?.click()}
                    >
                      <input
                        ref={watermarkRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onImageFile(f, "watermark_url");
                          e.target.value = "";
                        }}
                      />
                      <i className="fa-solid fa-cloud-arrow-up text-[var(--brand-secondary)]"></i>
                      <span className="text-sm font-semibold text-primary">
                        {dragWm ? "Drop to upload" : "Upload watermark (drag or click)"}
                      </span>
                      <span className="text-xs text-muted">PNG, JPG or SVG · max 1.5 MB</span>
                    </div>
                    {s.watermark_url && (
                      <button
                        onClick={() => set("watermark_url", "")}
                        className="text-xs font-semibold text-muted hover:text-[var(--danger)] transition"
                      >
                        <i className="fa-solid fa-xmark mr-1"></i> Remove watermark
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Presets */}
              <div className="border-t border-hair pt-6">
                <span className="mb-2 block text-sm font-semibold text-primary">Color presets</span>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((p) => {
                    const active =
                      s.brand_primary === p.primary &&
                      s.brand_secondary === p.secondary &&
                      s.brand_accent === p.accent;
                    return (
                      <button
                        key={p.name}
                        onClick={() => {
                          set("brand_primary", p.primary);
                          set("brand_secondary", p.secondary);
                          set("brand_accent", p.accent);
                        }}
                        className={`flex items-center gap-2 rounded-full border pl-1.5 pr-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-[var(--brand-secondary)] bg-[var(--brand-secondary)]/5 text-[var(--brand-secondary)] shadow-sm"
                            : "border-hair bg-white text-muted hover:border-[var(--brand-secondary)]/50"
                        }`}
                      >
                        <span className="flex">
                          <span
                            className="h-5 w-5 rounded-full border-2 border-white shadow-sm"
                            style={{ backgroundColor: p.primary }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border-2 border-white shadow-sm -ml-2"
                            style={{ backgroundColor: p.secondary }}
                          />
                          <span
                            className="h-5 w-5 rounded-full border-2 border-white shadow-sm -ml-2"
                            style={{ backgroundColor: p.accent }}
                          />
                        </span>
                        {p.name}
                        {active && <i className="fa-solid fa-check text-[var(--brand-secondary)] text-[10px]"></i>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {([
                  ["brand_primary",   "Primary",   "fa-circle"],
                  ["brand_secondary", "Secondary", "fa-circle-half-stroke"],
                  ["brand_accent",    "Accent",    "fa-circle-dot"],
                ] as const).map(([key, label, icon]) => (
                  <label key={key} className="block">
                    <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-primary">
                      <i className={`fa-solid ${icon} text-[10px]`} style={{ color: s[key] }}></i>
                      {label}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={s[key]}
                        onChange={(e) => set(key, e.target.value)}
                        className="h-10 w-12 rounded-lg border border-hair cursor-pointer bg-white p-0.5"
                      />
                      <input
                        value={s[key]}
                        onChange={(e) => set(key, e.target.value)}
                        className="w-full rounded-lg border border-hair px-2.5 py-2 text-xs font-mono focus:border-[var(--brand-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]/10 transition"
                      />
                    </div>
                  </label>
                ))}
              </div>

              {/* Live preview */}
              <div className="rounded-lg border border-hair bg-paper/60 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-3">
                  <i className="fa-solid fa-eye mr-1"></i> Live preview
                </p>
                <div className="flex items-center gap-3 flex-wrap">
                  <span
                    className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-white text-sm font-semibold shadow"
                    style={{ backgroundColor: s.brand_primary }}
                  >
                    <i className="fa-solid fa-rocket"></i> Primary button
                  </span>
                  <span
                    className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-white text-sm font-semibold shadow"
                    style={{ backgroundColor: s.brand_accent }}
                  >
                    <i className="fa-solid fa-bolt"></i> Accent
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: s.brand_primary }}>
                    <i className="fa-solid fa-link"></i> link text
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: `${s.brand_primary}1a`, color: s.brand_primary }}>
                    badge
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* ── AI instructions ─────────────────────────────────── */}
          <section className="card overflow-hidden">
            <header className="px-6 py-4 border-b border-hair flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-lg flex items-center justify-center text-white shadow bg-cyan-500">
                <i className="fa-solid fa-robot text-sm"></i>
              </span>
              <div className="flex-1">
                <h2 className="text-base font-semibold text-primary">AI instructions</h2>
                <p className="text-xs text-muted">System prompt used for every generation and chat.</p>
              </div>
              <button
                onClick={() => set("ai_instructions", defaults.ai_instructions)}
                className="text-xs font-semibold text-muted hover:text-[var(--brand-secondary)] transition"
              >
                <i className="fa-solid fa-rotate-left mr-1"></i> Reset
              </button>
            </header>
            <div className="p-6">
              <p className="text-sm text-muted mb-3">
                Persona / system prompt. Leave as default if unsure — customize to match your voice and standards.
              </p>
              <textarea
                className="input-base font-mono text-xs scroll-slim"
                style={{ height: "16rem" }}
                value={s.ai_instructions}
                onChange={(e) => set("ai_instructions", e.target.value)}
              />
            </div>
          </section>

          {/* ── SOW format ───────────────────────────────────────── */}
          <section className="card overflow-hidden">
            <header className="px-6 py-4 border-b border-hair flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-lg flex items-center justify-center text-white shadow bg-emerald-500">
                <i className="fa-solid fa-file-code text-sm"></i>
              </span>
              <div className="flex-1">
                <h2 className="text-base font-semibold text-primary">SOW format template</h2>
                <p className="text-xs text-muted">Markdown structure for generated SOWs.</p>
              </div>
              <button
                onClick={() => set("sow_format", defaults.sow_format)}
                className="text-xs font-semibold text-muted hover:text-[var(--brand-secondary)] transition"
              >
                <i className="fa-solid fa-rotate-left mr-1"></i> Reset
              </button>
            </header>
            <div className="p-6">
              <textarea
                className="input-base font-mono text-xs scroll-slim"
                style={{ height: "18rem" }}
                value={s.sow_format}
                onChange={(e) => set("sow_format", e.target.value)}
              />
            </div>
          </section>

          {/* Save bar (sticky-ish) */}
          <div className="card p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sticky bottom-3 z-30">
            <button
              onClick={save}
              disabled={saving}
              className="brand-btn rounded-lg px-6 py-3 text-sm font-semibold flex-1 sm:flex-none"
            >
              {saving ? (
                <span className="inline-flex items-center gap-2">
                  <SpinnerInline /> Saving...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <i className="fa-solid fa-floppy-disk"></i> Save all settings
                </span>
              )}
            </button>
            <span className="text-xs text-muted flex-1 text-center sm:text-left">
              <i className="fa-solid fa-circle-info text-muted mr-1"></i>
              Changes are applied immediately to brand colors.
            </span>
            {flash && (
              <span className="sm:hidden inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold px-3 py-1.5 anim-fade-in self-center">
                <i className="fa-solid fa-check"></i>{flash}
              </span>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
