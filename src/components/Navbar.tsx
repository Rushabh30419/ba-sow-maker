"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const NAV = [
  { href: "/projects", label: "Projects", icon: "fa-folder-open" },
  { href: "/projects/new", label: "New Project", icon: "fa-plus" },
  { href: "/organizations", label: "Organizations", icon: "fa-building" },
  { href: "/settings", label: "Settings", icon: "fa-gear" },
];

interface Me {
  id: string;
  email: string;
  name: string | null;
  role?: string;
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [brand, setBrand] = useState({ app_name: "BA SOW Maker", logo_url: "/logo.svg" });
  const [me, setMe] = useState<Me | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings)
          setBrand({
            app_name: d.settings.app_name || "BA SOW Maker",
            logo_url: d.settings.logo_url || "/logo.svg",
          });
      })
      .catch(() => {});
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setMe(d.user))
      .catch(() => {});
  }, [pathname]);

  if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin")) return null;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const initial = (me?.name || me?.email || "?").charAt(0).toUpperCase();
  const isAdmin = me?.role === "admin";

  return (
    <header className="sticky top-0 z-50 navbar-glass">
      <div className="w-full px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-4">
          <a href="/projects" className="flex items-center gap-2.5 group shrink-0">
            <span className="h-9 w-9 rounded-xl flex items-center justify-center text-white text-base shadow-lg group-hover:scale-105 transition-transform brand-bg">
              <i className="fa-solid fa-file-contract"></i>
            </span>
            <span className="text-[15px] font-bold text-white tracking-tight">{brand.app_name}</span>
          </a>

          <nav className="flex items-center gap-1">
            {NAV.map((n) => {
              const active = pathname === n.href || pathname.startsWith(n.href + "/");
              return (
                <a key={n.href} href={n.href} className={`pill-link ${active ? "active" : ""}`}>
                  <i className={`fa-solid ${n.icon} text-[13px]`}></i>
                  {n.label}
                </a>
              );
            })}

            {me && (
              <div className="relative ml-1">
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/15 pl-1.5 pr-2.5 py-1 transition border border-white/10"
                >
                  <span
                    className="h-7 w-7 rounded-full text-white flex items-center justify-center text-sm font-bold brand-bg"
                  >
                    {initial}
                  </span>
                  <i className="fa-solid fa-chevron-down text-[10px] text-white/70"></i>
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white shadow-2xl z-20 anim-fade-in overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
                        <p className="text-sm font-semibold text-slate-900 truncate">{me.name || "Account"}</p>
                        <p className="text-xs text-slate-500 truncate">{me.email}</p>
                      </div>
                      {isAdmin && (
                        <a href="/admin" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-violet-700 hover:bg-violet-50">
                          <i className="fa-solid fa-shield-halved w-4 text-center"></i> Admin Panel
                        </a>
                      )}
                      <a href="/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                        <i className="fa-solid fa-gear w-4 text-center text-slate-400"></i> Settings
                      </a>
                      <button
                        onClick={logout}
                        className="w-full flex items-center gap-2.5 text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 border-t border-slate-100"
                      >
                        <i className="fa-solid fa-right-from-bracket w-4 text-center"></i> Sign out
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}
