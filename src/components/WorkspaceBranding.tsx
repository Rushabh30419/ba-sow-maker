"use client";

import { useCallback, useEffect, useState } from "react";

type Key =
  | "app_name"
  | "logo_url"
  | "watermark_url"
  | "brand_primary"
  | "brand_secondary"
  | "brand_accent";

const COLORS: { key: Key; label: string }[] = [
  { key: "brand_primary", label: "Primary" },
  { key: "brand_secondary", label: "Secondary" },
  { key: "brand_accent", label: "Accent" },
];

// Matches the schema's ceiling. An image is inlined as base64, which is about
// a third larger than the file, so 1.5 MB of image is about 2 MB of text.
const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;

export default function WorkspaceBranding({
  tenantId,
  canManage,
}: {
  tenantId: string;
  canManage: boolean;
}) {
  const [values, setValues] = useState<Partial<Record<Key, string>>>({});
  const [defaults, setDefaults] = useState<Partial<Record<Key, string>>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/workspaces/${tenantId}/settings`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setValues(data.settings ?? {});
    setDefaults(data.defaults ?? {});
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  function set(key: Key, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function onImage(file: File, key: "logo_url" | "watermark_url") {
    if (file.size > MAX_IMAGE_BYTES) {
      setStatus("That image is over 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set(key, String(reader.result));
    reader.readAsDataURL(file);
  }

  async function save(patch: Partial<Record<Key, string | null>>) {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/workspaces/${tenantId}/settings`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Could not save.");
        return;
      }
      setValues(data.settings ?? {});
      setStatus("Saved. This applies to every document this workspace exports.");
    } finally {
      setBusy(false);
    }
  }

  const logo = values.logo_url;

  return (
    <section className="mt-8">
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Branding</h2>
      <p className="mt-1 text-xs text-slate-500">
        Applied to every document exported from this workspace, whoever exports
        it. Leave a field empty to fall back to the platform default.
      </p>

      <div className="card mt-3 space-y-4 p-5">
        {status && <p className="text-xs font-semibold text-slate-700">{status}</p>}

        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Name on documents</span>
          <input
            maxLength={200}
            disabled={!canManage}
            value={values.app_name ?? ""}
            placeholder={defaults.app_name ?? ""}
            onChange={(e) => set("app_name", e.target.value)}
            className="mt-1 input-base"
          />
        </label>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700">Logo</span>
            <div className="mt-1 flex items-center gap-3">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt="Workspace logo"
                  className="h-10 w-auto max-w-[140px] rounded border border-slate-200 bg-white object-contain p-1"
                />
              ) : (
                <span className="text-xs text-slate-400">Platform default</span>
              )}
              {canManage && (
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImage(f, "logo_url");
                  }}
                  className="text-xs"
                />
              )}
            </div>
          </div>

          {COLORS.map((c) => (
            <label key={c.key} className="block">
              <span className="block text-xs font-semibold text-slate-700">{c.label}</span>
              <input
                type="color"
                disabled={!canManage}
                value={values[c.key] || defaults[c.key] || "#7c3aed"}
                onChange={(e) => set(c.key, e.target.value)}
                className="mt-1 h-9 w-16 cursor-pointer rounded border border-slate-200"
              />
            </label>
          ))}
        </div>

        {canManage && (
          <div className="flex gap-2">
            <button
              disabled={busy}
              onClick={() => save(values)}
              className="brand-btn rounded-xl px-4 py-2 text-sm font-bold"
            >
              Save branding
            </button>
            <button
              disabled={busy}
              onClick={() =>
                save({
                  app_name: null,
                  logo_url: null,
                  watermark_url: null,
                  brand_primary: null,
                  brand_secondary: null,
                  brand_accent: null,
                })
              }
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset to default
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
