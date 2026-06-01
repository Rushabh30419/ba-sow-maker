"use client";

import { useEffect } from "react";

// Applies the signed-in user's brand colors as CSS variables on :root, so the
// whole UI (buttons, navbar, accents) reflects their branding. Falls back to
// the defaults baked into globals.css when settings are unavailable.
export default function ThemeProvider() {
  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.settings) return;
        const root = document.documentElement;
        const { brand_primary, brand_secondary, brand_accent } = d.settings;
        if (brand_primary) root.style.setProperty("--brand-primary", brand_primary);
        if (brand_secondary) root.style.setProperty("--brand-secondary", brand_secondary);
        if (brand_accent) root.style.setProperty("--brand-accent", brand_accent);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
