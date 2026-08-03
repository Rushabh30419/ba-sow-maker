"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageLoader } from "@/components/LoadingSpinner";
import ErrorBoundary from "@/components/ErrorBoundary";

interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  personal: boolean;
  role: string;
  memberCount: number;
  tenantCount: number;
}

const ROLE_BADGE: Record<string, string> = {
  OWNER: "badge badge-violet",
  ADMIN: "badge badge-cyan",
  BILLING: "badge badge-amber",
  MEMBER: "badge badge-slate",
  GUEST: "badge badge-slate",
};

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState<OrganizationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const res = await fetch("/api/organizations");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load organizations.");
      setOrgs(data.organizations || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load organizations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/organizations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create the organization.");
      setName("");
      setCreating(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the organization.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PageLoader message="Loading organizations..." />;

  return (
    <ErrorBoundary>
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Organizations</h1>
            <p className="mt-1 text-sm text-slate-500">
              An organization holds your workspaces, members and billing.
            </p>
          </div>
          <button
            onClick={() => setCreating((v) => !v)}
            className="brand-btn rounded-xl px-4 py-2.5 text-sm font-bold"
          >
            <i className="fa-solid fa-plus mr-2" />
            New organization
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {creating && (
          <form onSubmit={create} className="card mt-6 p-5">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Organization name</span>
              <input
                autoFocus
                required
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 input-base"
                placeholder="Acme Consulting"
              />
            </label>
            <p className="mt-2 text-xs text-slate-500">
              A workspace called Default is created inside it, with you as owner.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="brand-btn rounded-xl px-4 py-2 text-sm font-bold"
              >
                {busy ? "Creating..." : "Create"}
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 grid gap-3">
          {orgs.map((org) => (
            <Link
              key={org.id}
              href={`/organizations/${org.id}`}
              className="card card-hover flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold text-slate-900">{org.name}</span>
                  {org.personal && (
                    <span className="badge badge-slate" title="Created automatically for your account">
                      Personal
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  /{org.slug} &middot; {org.memberCount}{" "}
                  {org.memberCount === 1 ? "member" : "members"} &middot; {org.tenantCount}{" "}
                  {org.tenantCount === 1 ? "workspace" : "workspaces"}
                </div>
              </div>
              <span className={ROLE_BADGE[org.role] ?? "badge badge-slate"}>{org.role}</span>
            </Link>
          ))}

          {orgs.length === 0 && (
            <div className="card p-10 text-center text-sm text-slate-500">
              You are not a member of any organization yet.
            </div>
          )}
        </div>
      </main>
    </ErrorBoundary>
  );
}
