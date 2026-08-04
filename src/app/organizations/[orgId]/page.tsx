"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PageLoader } from "@/components/LoadingSpinner";
import ErrorBoundary from "@/components/ErrorBoundary";

interface Member {
  userId: string;
  email: string;
  name: string | null;
  role: string;
  status: string;
  joinedAt: string;
}

interface Invitation {
  id: string;
  email: string;
  orgRole: string;
  status: string;
  expiresAt: string;
  tenant: { id: string; name: string } | null;
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  personal: boolean;
  viewerRole: string;
  tenants: {
    id: string;
    name: string;
    slug: string;
    _count: { memberships: number; projects: number };
  }[];
}

const ORG_ROLES = ["OWNER", "ADMIN", "BILLING", "MEMBER", "GUEST"] as const;
const MANAGE_ROLES = ["OWNER", "ADMIN"];

export default function OrganizationDetailPage() {
  const params = useParams<{ orgId: string }>();
  const router = useRouter();
  const orgId = params.orgId;

  const [org, setOrg] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<string>("MEMBER");
  const [inviteTenantId, setInviteTenantId] = useState<string>("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [newWorkspace, setNewWorkspace] = useState("");
  const [busy, setBusy] = useState(false);

  const canManage = org ? MANAGE_ROLES.includes(org.viewerRole) : false;

  const load = useCallback(async () => {
    setError(null);
    try {
      const orgRes = await fetch(`/api/organizations/${orgId}`);
      const orgData = await orgRes.json();
      if (!orgRes.ok) throw new Error(orgData.error || "Could not load the organization.");
      setOrg(orgData.organization);

      const memberRes = await fetch(`/api/organizations/${orgId}/members`);
      const memberData = await memberRes.json();
      if (memberRes.ok) setMembers(memberData.members || []);

      // Only managers may list invitations; a 403 here is expected for others.
      const inviteRes = await fetch(`/api/organizations/${orgId}/invitations`);
      if (inviteRes.ok) setInvitations((await inviteRes.json()).invitations || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the organization.");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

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

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setInviteLink(null);
    const data = await act(
      () =>
        fetch(`/api/organizations/${orgId}/invitations`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: inviteEmail.trim(),
            orgRole: inviteRole,
            tenantId: inviteTenantId || null,
          }),
        }),
      "Invitation created. Copy the link below and send it."
    );
    if (data?.acceptUrl) {
      setInviteEmail("");
      setInviteLink(data.acceptUrl);
    }
  }

  if (loading) return <PageLoader message="Loading organization..." />;
  if (!org) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <p className="text-sm text-[var(--danger)]">{error || "Organization not found."}</p>
        <Link href="/organizations" className="mt-4 inline-block text-sm text-[var(--brand-secondary)] hover:underline">
          Back to organizations
        </Link>
      </main>
    );
  }

  return (
    <ErrorBoundary>
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <Link href="/organizations" className="text-xs text-muted hover:text-primary">
          <i className="fa-solid fa-arrow-left mr-1" /> All organizations
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-primary">{org.name}</h1>
            <p className="mt-1 text-sm text-muted">
              /{org.slug} &middot; you are {org.viewerRole.toLowerCase()}
            </p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-6 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-4 py-3 text-sm text-[var(--danger)]">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </div>
        )}

        {/* ── Workspaces ─────────────────────────────────────────────── */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Workspaces</h2>
          <div className="mt-3 grid gap-2">
            {org.tenants.map((t) => (
              <Link
                key={t.id}
                href={`/workspaces/${t.id}`}
                className="card card-hover flex items-center justify-between gap-4 p-4"
              >
                <div>
                  <div className="font-semibold text-primary">{t.name}</div>
                  <div className="mt-0.5 text-xs text-muted">
                    {t._count.memberships} {t._count.memberships === 1 ? "member" : "members"} &middot;{" "}
                    {t._count.projects} {t._count.projects === 1 ? "project" : "projects"}
                  </div>
                </div>
                <span className="badge badge-slate">/{t.slug}</span>
              </Link>
            ))}
          </div>

          {canManage && (
            <form
              className="mt-3 flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newWorkspace.trim()) return;
                act(
                  () =>
                    fetch(`/api/organizations/${orgId}/tenants`, {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ name: newWorkspace.trim() }),
                    }),
                  "Workspace created."
                ).then(() => setNewWorkspace(""));
              }}
            >
              <input
                value={newWorkspace}
                onChange={(e) => setNewWorkspace(e.target.value)}
                className="input-base max-w-xs"
                placeholder="New workspace name"
                maxLength={200}
                aria-label="New workspace name"
              />
              <button
                type="submit"
                disabled={busy || !newWorkspace.trim()}
                className="rounded-lg border border-hair px-4 py-2 text-sm font-semibold text-primary hover:bg-paper"
              >
                <i className="fa-solid fa-plus mr-2" />
                Add workspace
              </button>
            </form>
          )}
        </section>

        {/* ── Members ────────────────────────────────────────────────── */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            Members ({members.length})
          </h2>
          <div className="card mt-3 divide-y divide-hair">
            {members.map((m, idx) => (
              <div key={m.userId} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${idx % 2 === 1 ? "bg-paper" : ""}`}>
                <div className="min-w-0">
                  <div className="truncate font-semibold text-primary">{m.name || m.email}</div>
                  <div className="truncate text-xs text-muted">{m.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  {canManage ? (
                    <select
                      value={m.role}
                      disabled={busy}
                      onChange={(e) =>
                        act(
                          () =>
                            fetch(`/api/organizations/${orgId}/members/${m.userId}`, {
                              method: "PATCH",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({ role: e.target.value }),
                            }),
                          "Role updated."
                        )
                      }
                      className="input-base !py-1.5 !text-xs"
                      aria-label={`Role for ${m.email}`}
                    >
                      {ORG_ROLES.map((r) => (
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
                            fetch(`/api/organizations/${orgId}/members/${m.userId}`, {
                              method: "DELETE",
                            }),
                          "Member removed."
                        )
                      }
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/5"
                      aria-label={`Remove ${m.email}`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Invitations ────────────────────────────────────────────── */}
        {canManage && (
          <section className="mt-8">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Invite someone</h2>

            <form onSubmit={invite} className="card mt-3 grid gap-3 p-5 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="input-base"
                placeholder="person@company.com"
                aria-label="Email address to invite"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="input-base"
                aria-label="Organization role"
              >
                {ORG_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                value={inviteTenantId}
                onChange={(e) => setInviteTenantId(e.target.value)}
                className="input-base"
                aria-label="Workspace to grant"
              >
                <option value="">No workspace</option>
                {org.tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="brand-btn rounded-lg px-4 py-2 text-sm font-semibold"
              >
                Invite
              </button>
            </form>

            {inviteLink && (
              <div className="mt-3 rounded-lg border border-[var(--brand-secondary)]/30 bg-[var(--brand-secondary)]/5 p-4">
                <p className="text-xs font-semibold text-[var(--brand-secondary)]">
                  Copy this link now. It is shown once and cannot be retrieved later.
                </p>
                <div className="mt-2 flex gap-2">
                  <input readOnly value={inviteLink} className="input-base font-mono !text-xs" />
                  <button
                    onClick={() => navigator.clipboard?.writeText(inviteLink)}
                    className="rounded-lg bg-[var(--brand-secondary)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}

            {invitations.length > 0 && (
              <div className="card mt-3 divide-y divide-hair">
                {invitations.map((inv) => (
                  <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-primary">{inv.email}</div>
                      <div className="text-xs text-muted">
                        {inv.orgRole}
                        {inv.tenant ? ` · ${inv.tenant.name}` : ""} &middot; expires{" "}
                        {new Date(inv.expiresAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          inv.status === "PENDING"
                            ? "badge badge-cyan"
                            : inv.status === "ACCEPTED"
                              ? "badge badge-emerald"
                              : "badge badge-slate"
                        }
                      >
                        {inv.status}
                      </span>
                      {inv.status === "PENDING" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            act(
                              () =>
                                fetch(`/api/organizations/${orgId}/invitations/${inv.id}`, {
                                  method: "DELETE",
                                }),
                              "Invitation revoked."
                            )
                          }
                          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/5"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ── Danger zone ────────────────────────────────────────────── */}
        {org.viewerRole === "OWNER" && !org.personal && (
          <section className="mt-10">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--danger)]">Danger zone</h2>
            <div className="mt-3 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 p-5">
              <p className="text-sm text-red-800">
                Deleting this organization permanently removes every workspace, project and
                document inside it. This cannot be undone.
              </p>
              <button
                disabled={busy}
                onClick={async () => {
                  if (
                    !confirm(
                      `Delete "${org.name}" and everything inside it? This cannot be undone.`
                    )
                  )
                    return;
                  const ok = await act(
                    () => fetch(`/api/organizations/${orgId}`, { method: "DELETE" })
                  );
                  if (ok) router.push("/organizations");
                }}
                className="mt-3 rounded-lg bg-[var(--danger)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Delete organization
              </button>
            </div>
          </section>
        )}
      </main>
    </ErrorBoundary>
  );
}
