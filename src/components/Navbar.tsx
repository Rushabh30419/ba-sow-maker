"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const NAV = [
  { href: "/projects", label: "Projects", icon: "fa-folder-open" },
  { href: "/projects/new", label: "New Project", icon: "fa-plus" },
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
    <header className="sticky top-0 z-50 brand-gradient shadow-lg">
      <div className="w-full px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between">
          <a href="/projects" className="flex items-center gap-2.5 group">
            <img
              src={brand.logo_url}
              alt=""
              className="h-8 w-8 rounded-lg object-contain bg-white/20 p-1 group-hover:scale-110 transition-transform"
            />
            <span className="text-base font-bold text-white tracking-tight">{brand.app_name}</span>
          </a>

          <nav className="flex items-center gap-1">
            {NAV.map((n) => {
              const active = pathname.startsWith(n.href);
              return (
                <a
                  key={n.href}
                  href={n.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                    active ? "bg-white text-[color:var(--brand-primary)] shadow" : "text-white/90 hover:bg-white/20"
                  }`}
                >
                  <i className={`fa-solid ${n.icon} mr-1.5`}></i>
                  {n.label}
                </a>
              );
            })}

            {me && (
              <div className="relative ml-2">
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-lg bg-white/15 hover:bg-white/25 px-2 py-1.5 transition"
                >
                  <span className="h-7 w-7 rounded-full bg-white text-[color:var(--brand-primary)] flex items-center justify-center text-sm font-bold">
                    {initial}
                  </span>
                  <i className="fa-solid fa-chevron-down text-[10px] text-white/80"></i>
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white shadow-xl z-20 anim-fade-in overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-100">
                        <p className="text-sm font-semibold text-ink truncate">{me.name || "Account"}</p>
                        <p className="text-xs text-slate-500 truncate">{me.email}</p>
                      </div>
                      {isAdmin && (
                        <a href="/admin" className="block px-4 py-2.5 text-sm text-violet-600 hover:bg-violet-50">
                          <i className="fa-solid fa-shield-halved mr-2"></i> Admin Panel
                        </a>
                      )}
                      <a href="/settings" className="block px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                        <i className="fa-solid fa-gear mr-2 text-slate-400"></i> Settings
                      </a>
                      <button
                        onClick={logout}
                        className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"
                      >
                        <i className="fa-solid fa-right-from-bracket mr-2"></i> Sign out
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
