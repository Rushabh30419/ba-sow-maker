"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/projects/new", label: "New Project" },
  { href: "/settings", label: "Settings" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [brand, setBrand] = useState<{ app_name: string; logo_url: string }>({
    app_name: "BA SOW Maker",
    logo_url: "/logo.svg",
  });

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) =>
        setBrand({
          app_name: d.settings.app_name || "BA SOW Maker",
          logo_url: d.settings.logo_url || "/logo.svg",
        })
      )
      .catch(() => {});
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
        <a href="/" className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brand.logo_url} alt="" className="h-8 w-8 rounded-md object-contain" />
          <span className="text-base font-semibold tracking-tight">{brand.app_name}</span>
        </a>
        <nav className="flex items-center gap-1">
          {NAV.map((n) => {
            const active =
              n.href === "/"
                ? pathname === "/"
                : pathname.startsWith(n.href);
            return (
              <a
                key={n.href}
                href={n.href}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-brand text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {n.label}
              </a>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
