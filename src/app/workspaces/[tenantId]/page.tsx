"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PageLoader } from "@/components/LoadingSpinner";
import ErrorBoundary from "@/components/ErrorBoundary";
import WorkspaceBranding from "@/components/WorkspaceBranding";

interface Member {
  userId: string;
  email: string;
  name: string | null;
  role: string;
  joinedAt: string;
}

interface Candidate {
  userId: string;
  email: string;
  name: string | null;
  orgRole: string;
}

interface Workspace {
  id: string;
  name: string;
  slug: string;
  orgId: string;
  organization: { id: string; name: string; slug: string };
  _count: { memberships: number; projects: number; documents: number };
  access: { tenantRole: string | null; orgRole: string; viaOrg: boolean };
}

const TENANT_ROLES = ["ADMIN", "MANAGER", "CONTRIBUTOR", "VIEWER"] as const;
const ORG_MANAGE = ["OWNER", "ADMIN"];

export default function WorkspacePage() {
  const params = useParams<{ tenantId: string }>();
  const router = useRouter();
  const tenantId = params.tenantId;

  const [ws, setWs] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [addUserId, setAddUserId] = useState("");
  const [addRole, setAddRole] = useState<string>("CONTRIBUTOR");

  const canManage = ws
    ? ws.access.tenantRole === "ADMIN" || ORG_MANAGE.includes(ws.access.orgRole)
    : false;

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/tenants/${tenantId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load this workspace.");
      setWs(data.tenant);
      setName(data.tenant.name);

      const memberRes = await fetch(`/api/tenants/${tenantId}/members`);
      if (memberRes.ok) setMembers((await memberRes.json()).members || []);

      // 403 here is expected for non-managers.
      const candRes = await fetch(`/api/tenants/${tenantId}/addable-members`);
      if (candRes.ok) setCandidates((await candRes.json()).candidates || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this workspace.");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(fn: () => Promise<Response>, successMessage?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fn();
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "That did not work.");
      if (successMessage) setNotice(successMessage);
      await load();
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PageLoader message="Loading workspace..." />;
  if (!ws) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <p className="text-sm text-red-600">{error || "Workspace not found."}</p>
        <Link href="/organizations" className="mt-4 inline-block text-sm text-violet-600 hover:underline">
          Back to organizations
        </Link>
      </main>
    );
  }

  return (
    <ErrorBoundary>
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <Link
          href={`/organizations/${ws.orgId}`}
          className="text-xs text-slate-500 hover:text-slate-800"
        >
          <i className="fa-solid fa-arrow-left mr-1" /> {ws.organization.name}
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{ws.name}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {ws._count.projects} {ws._count.projects === 1 ? "project" : "projects"} &middot;{" "}
              {ws._count.documents} {ws._count.documents === 1 ? "document" : "documents"} &middot;{" "}
              {ws._count.memberships} {ws._count.memberships === 1 ? "member" : "members"}
            </p>
          </div>
          {ws.access.viaOrg && (
            <span className="badge badge-amber" title="You are not a member of this workspace">
              Access via organization role
            </span>
          )}
        </div>

        {error && (
          <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </div>
        )}

        {/* ── Settings ───────────────────────────────────────────────── */}
        {canManage && (
          <section className="mt-8">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Settings</h2>
            <form
              className="card mt-3 flex flex-wrap items-end gap-3 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () =>
                    fetch(`/api/tenants/${tenantId}`, {
                      method: "PATCH",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ name: name.trim() }),
                    }),
                  "Workspace renamed."
                );
              }}
            >
              <label className="min-w-[240px] flex-1">
                <span className="text-xs font-semibold text-slate-700">Name</span>
                <input
                  required
                  maxLength={200}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 input-base"
                />
              </label>
              <button
                type="submit"
                disabled={busy || name.trim() === ws.name}
                className="brand-btn rounded-xl px-4 py-2 text-sm font-bold"
              >
                Save
              </button>
            </form>
          </section>
        )}

        {/* ── Branding ───────────────────────────────────────────────── */}
        <WorkspaceBranding tenantId={tenantId} canManage={canManage} />

        {/* ── Members ────────────────────────────────────────────────── */}
        <section className="mt-8">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Members ({members.length})
          </h2>

          {canManage && candidates.length > 0 && (
            <form
              className="card mt-3 grid gap-3 p-5 sm:grid-cols-[2fr_1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                if (!addUserId) return;
                act(
                  () =>
                    fetch(`/api/tenants/${tenantId}/members`, {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ userId: addUserId, role: addRole }),
                    }),
                  "Member added."
                ).then(() => setAddUserId(""));
              }}
            >
              <select
                value={addUserId}
                onChange={(e) => setAddUserId(e.target.value)}
                className="input-base"
                aria-label="Organization member to add"
              >
                <option value="">Add an organization member...</option>
                {candidates.map((c) => (
                  <option key={c.userId} value={c.userId}>
                    {c.name ? `${c.name} (${c.email})` : c.email}
                  </option>
                ))}
              </select>
              <select
                value={addRole}
                onChange={(e) => setAddRole(e.target.value)}
                className="input-base"
                aria-label="Workspace role"
              >
                {TENANT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy || !addUserId}
                className="brand-btn rounded-xl px-4 py-2 text-sm font-bold"
              >
                Add
              </button>
            </form>
          )}

          <div className="card mt-3 divide-y divide-slate-100">
            {members.map((m) => (
              <div key={m.userId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-900">{m.name || m.email}</div>
                  <div className="truncate text-xs text-slate-500">{m.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  {canManage ? (
                    <select
                      value={m.role}
                      disabled={busy}
                      onChange={(e) =>
                        act(
                          () =>
                            fetch(`/api/tenants/${tenantId}/members/${m.userId}`, {
                              method: "PATCH",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({ role: e.target.value }),
                            }),
                          "Role updated."
                        )
                      }
                      className="input-base !py-1.5 !text-xs"
                      aria-label={`Workspace role for ${m.email}`}
                    >
                      {TENANT_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="badge badge-slate">{m.role}</span>
                  )}
                  {canManage && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        act(
                          () =>
                            fetch(`/api/tenants/${tenantId}/members/${m.userId}`, {
                              method: "DELETE",
                            }),
                          "Member removed."
                        )
                      }
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      aria-label={`Remove ${m.email} from this workspace`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}

            {members.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-500">
                Nobody has been added to this workspace yet.
              </div>
            )}
          </div>
        </section>

        {/* ── Danger zone ────────────────────────────────────────────── */}
        {ORG_MANAGE.includes(ws.access.orgRole) && (
          <section className="mt-10">
            <h2 className="text-sm font-bold uppercase tracking-wide text-red-500">Danger zone</h2>
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-5">
              <p className="text-sm text-red-800">
                Deleting this workspace permanently removes its {ws._count.projects}{" "}
                {ws._count.projects === 1 ? "project" : "projects"} and every document and chat
                inside it. This cannot be undone.
              </p>
              <button
                disabled={busy}
                onClick={async () => {
                  if (!confirm(`Delete "${ws.name}" and everything inside it?`)) return;
                  const ok = await act(() =>
                    fetch(`/api/tenants/${tenantId}`, { method: "DELETE" })
                  );
                  if (ok) router.push(`/organizations/${ws.orgId}`);
                }}
                className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
              >
                Delete workspace
              </button>
            </div>
          </section>
        )}
      </main>
    </ErrorBoundary>
  );
}
