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
  const [brand, setBrand] = useState({ app_name: "BA SOW Maker", logo_url: "/logo.svg" });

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
    <header className="sticky top-0 z-50 bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 shadow-lg">
      <div className="w-full px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between">
          <a href="/" className="flex items-center gap-2.5 group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand.logo_url}
              alt=""
              className="h-8 w-8 rounded-lg object-contain bg-white/20 p-1 group-hover:scale-110 transition-transform"
            />
            <span className="text-base font-bold text-white tracking-tight">
              {brand.app_name}
            </span>
          </a>
          <nav className="flex items-center gap-1">
            {NAV.map((n) => {
              const active =
                n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
              return (
                <a
                  key={n.href}
                  href={n.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                    active
                      ? "bg-white text-violet-700 shadow"
                      : "text-white/90 hover:bg-white/20"
                  }`}
                >
                  {n.label}
                </a>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
