"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import NotificationBell from "./NotificationBell";
import Link from "next/link";

const NAV = [
  { href: "/projects", label: "Projects", icon: "fa-folder-open" },
  { href: "/projects/new", label: "New project", icon: "fa-plus" },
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
  const [mobileOpen, setMobileOpen] = useState(false);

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

  // Close mobile menu on route change
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin")) return null;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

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
  const showSwitcher = tenants.length > 1;

  return (
    <header className="sticky top-0 z-50 navbar-glass">
      <div className="w-full px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-4">
          {/* Brand */}
          <Link href="/projects" className="flex items-center gap-2.5 group shrink-0">
            <span className="h-9 w-9 rounded-lg flex items-center justify-center text-white text-base shadow-sm group-hover:brightness-110 transition-all brand-bg">
              <i className="fa-solid fa-file-contract"></i>
            </span>
            <span className="font-serif text-[15px] font-semibold text-primary tracking-tight">{brand.app_name}</span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1">
            {showSwitcher && activeTenant && (
              <div className="relative mr-1">
                <button
                  onClick={() => setSwitcherOpen((v) => !v)}
                  disabled={switching}
                  aria-haspopup="listbox"
                  aria-expanded={switcherOpen}
                  className="flex max-w-[220px] items-center gap-2 rounded-lg border border-hair bg-surface px-3 py-1.5 text-xs font-medium text-muted transition hover:border-[var(--brand-secondary)] hover:text-primary"
                >
                  <i className="fa-solid fa-layer-group text-[11px]" />
                  <span className="truncate">{activeTenant.tenantName}</span>
                  <i className="fa-solid fa-chevron-down text-[9px]" />
                </button>
                {switcherOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setSwitcherOpen(false)} />
                    <div
                      role="listbox"
                      className="anim-fade-in absolute left-0 z-20 mt-2 max-h-80 w-72 overflow-auto rounded-lg border border-hair bg-surface shadow-xl"
                    >
                      <div className="border-b border-hair bg-paper px-4 py-2 text-[11px] font-mono uppercase tracking-wider text-muted">
                        Switch workspace
                      </div>
                      {tenants.map((t) => (
                        <button
                          key={t.tenantId}
                          role="option"
                          aria-selected={t.tenantId === activeTenantId}
                          onClick={() => switchTenant(t.tenantId)}
                          className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition hover:bg-paper ${
                            t.tenantId === activeTenantId ? "bg-[var(--brand-accent)]/8" : ""
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-primary">
                              {t.tenantName}
                            </span>
                            <span className="block truncate text-xs text-muted">
                              {t.orgPersonal ? "Personal" : t.orgName}
                            </span>
                          </span>
                          {t.tenantId === activeTenantId && (
                            <i className="fa-solid fa-check text-xs text-[var(--brand-accent)]" />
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
                  className="flex items-center gap-2 rounded-lg border border-hair bg-surface pl-1.5 pr-2.5 py-1 transition hover:border-[var(--brand-secondary)]"
                >
                  <span className="h-7 w-7 rounded-md text-white flex items-center justify-center text-sm font-semibold brand-bg">
                    {initial}
                  </span>
                  <i className="fa-solid fa-chevron-down text-[10px] text-muted"></i>
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-60 rounded-lg border border-hair bg-surface shadow-xl z-20 anim-fade-in overflow-hidden">
                      <div className="px-4 py-3 border-b border-hair bg-paper">
                        <p className="text-sm font-semibold text-primary truncate">{me.name || "Account"}</p>
                        <p className="text-xs text-muted truncate">{me.email}</p>
                      </div>
                      {isAdmin && (
                        <Link href="/admin" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-[var(--brand-secondary)] hover:bg-paper">
                          <i className="fa-solid fa-shield-halved w-4 text-center"></i> Admin Panel
                        </Link>
                      )}
                      <Link href="/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-paper">
                        <i className="fa-solid fa-gear w-4 text-center text-muted"></i> Settings
                      </Link>
                      <button
                        onClick={logout}
                        className="w-full flex items-center gap-2.5 text-left px-4 py-2.5 text-sm text-[var(--danger)] hover:bg-[var(--danger)]/5 border-t border-hair"
                      >
                        <i className="fa-solid fa-right-from-bracket w-4 text-center"></i> Sign out
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </nav>

          {/* Mobile hamburger */}
          <button
            className="md:hidden rounded-lg p-2 text-muted hover:text-primary hover:bg-paper"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              {mobileOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <>
            <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm md:hidden" onClick={() => setMobileOpen(false)} />
            <nav className="md:hidden absolute top-full left-0 right-0 bg-surface border-b border-hair shadow-lg p-4 space-y-1 anim-slide-up">
              {NAV.map((n) => {
                const active = pathname === n.href || pathname.startsWith(n.href + "/");
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    className={`block rounded-lg px-4 py-3 text-sm font-medium transition ${
                      active ? "bg-[var(--brand-primary)]/5 text-primary font-semibold" : "text-muted hover:bg-paper hover:text-primary"
                    }`}
                  >
                    {n.label}
                  </Link>
                );
              })}
              <hr className="border-hair my-2" />
              {me && (
                <>
                  <div className="px-4 py-2 text-xs text-muted">{me.email}</div>
                  {isAdmin && (
                    <Link href="/admin" className="block rounded-lg px-4 py-3 text-sm font-medium text-[var(--brand-secondary)] hover:bg-paper">Admin Panel</Link>
                  )}
                  <button onClick={logout} className="w-full text-left rounded-lg px-4 py-3 text-sm font-medium text-[var(--danger)] hover:bg-[var(--danger)]/5">Sign out</button>
                </>
              )}
            </nav>
          </>
        )}
      </div>
    </header>
  );
}
