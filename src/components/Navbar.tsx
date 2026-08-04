"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import NotificationBell from "./NotificationBell";
import Link from "next/link";

const NAV = [
  { href: "/projects", label: "Projects", icon: "fa-folder-open" },
  { href: "/projects/new", label: "New Project", icon: "fa-plus" },
  { href: "/analytics", label: "Usage", icon: "fa-chart-line" },
  { href: "/organizations", label: "Organizations", icon: "fa-building" },
  { href: "/settings", label: "Settings", icon: "fa-gear" },
];

interface Me {
  id: string;
  email: string;
  name: string | null;
  role?: string;
}

interface TenantSummary {
  tenantId: string;
  tenantName: string;
  orgId: string;
  orgName: string;
  orgPersonal: boolean;
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [brand, setBrand] = useState({ app_name: "BA SOW Maker", logo_url: "/logo.svg" });
  const [me, setMe] = useState<Me | null>(null);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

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
      .then((d) => {
        setMe(d.user ?? null);
        setTenants(d.tenants ?? []);
        setActiveTenantId(d.activeTenant?.tenantId ?? null);
      })
      .catch(() => {});
  }, [pathname]);

  if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin")) return null;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  /** Switch workspace, then reload so every scoped view refetches. */
  async function switchTenant(tenantId: string) {
    if (tenantId === activeTenantId) return setSwitcherOpen(false);
    setSwitching(true);
    try {
      const res = await fetch("/api/auth/tenant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId }),
      });
      if (res.ok) {
        setActiveTenantId(tenantId);
        setSwitcherOpen(false);
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  const initial = (me?.name || me?.email || "?").charAt(0).toUpperCase();
  const isAdmin = me?.role === "admin";
  const activeTenant = tenants.find((t) => t.tenantId === activeTenantId) ?? null;
  // A single personal workspace is not a choice worth rendering a control for.
  const showSwitcher = tenants.length > 1;

  return (
    <header className="sticky top-0 z-50 navbar-glass">
      <div className="w-full px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-4">
          <Link href="/projects" className="flex items-center gap-2.5 group shrink-0">
            <span className="h-9 w-9 rounded-xl flex items-center justify-center text-white text-base shadow-lg group-hover:scale-105 transition-transform brand-bg">
              <i className="fa-solid fa-file-contract"></i>
            </span>
            <span className="text-[15px] font-bold text-white tracking-tight">{brand.app_name}</span>
          </Link>

          <nav className="flex items-center gap-1">
            {showSwitcher && activeTenant && (
              <div className="relative mr-1">
                <button
                  onClick={() => setSwitcherOpen((v) => !v)}
                  disabled={switching}
                  aria-haspopup="listbox"
                  aria-expanded={switcherOpen}
                  className="flex max-w-[220px] items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
                >
                  <i className="fa-solid fa-layer-group text-[11px] text-white/70" />
                  <span className="truncate">{activeTenant.tenantName}</span>
                  <i className="fa-solid fa-chevron-down text-[9px] text-white/70" />
                </button>
                {switcherOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setSwitcherOpen(false)} />
                    <div
                      role="listbox"
                      className="anim-fade-in absolute left-0 z-20 mt-2 max-h-80 w-72 overflow-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
                    >
                      <div className="border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        Switch workspace
                      </div>
                      {tenants.map((t) => (
                        <button
                          key={t.tenantId}
                          role="option"
                          aria-selected={t.tenantId === activeTenantId}
                          onClick={() => switchTenant(t.tenantId)}
                          className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm hover:bg-slate-50 ${
                            t.tenantId === activeTenantId ? "bg-violet-50/60" : ""
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-slate-900">
                              {t.tenantName}
                            </span>
                            <span className="block truncate text-xs text-slate-500">
                              {t.orgPersonal ? "Personal" : t.orgName}
                            </span>
                          </span>
                          {t.tenantId === activeTenantId && (
                            <i className="fa-solid fa-check text-xs text-violet-600" />
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {NAV.map((n) => {
              const active = pathname === n.href || pathname.startsWith(n.href + "/");
              return (
                <Link key={n.href} href={n.href} className={`pill-link ${active ? "active" : ""}`}>
                  <i className={`fa-solid ${n.icon} text-[13px]`}></i>
                  {n.label}
                </Link>
              );
            })}

            {me && <NotificationBell />}

            {me && (
              <div className="relative ml-1">
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Account menu"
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
                        <Link href="/admin" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-violet-700 hover:bg-violet-50">
                          <i className="fa-solid fa-shield-halved w-4 text-center"></i> Admin Panel
                        </Link>
                      )}
                      <Link href="/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                        <i className="fa-solid fa-gear w-4 text-center text-slate-400"></i> Settings
                      </Link>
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
