"use client";

import { useCallback, useEffect, useState } from "react";

interface Plan {
  key: string;
  label: string;
  monthlyCostLimitUsd: number | null;
  description: string;
}

interface Summary {
  plans: Plan[];
  orgId: string;
  orgName: string;
  plan: Plan;
  planKey: string;
  limitUsd: number | null;
  limitIsOverride: boolean;
  billingEmail: string | null;
  spendThisMonthUsd: number;
  remainingUsd: number | null;
  percentUsed: number | null;
  periodStart: string;
  byWorkspace: { tenantId: string; name: string; costUsd: number }[];
}

function money(n: number): string {
  if (n === 0) return "$0.00";
  return n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

export default function BillingPage({ params }: { params: { orgId: string } }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [limitInput, setLimitInput] = useState("");
  const [emailInput, setEmailInput] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/organizations/${params.orgId}/billing`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not load billing.");
      return;
    }
    setSummary(data);
    setLimitInput(data.limitIsOverride && data.limitUsd !== null ? String(data.limitUsd) : "");
    setEmailInput(data.billingEmail ?? "");
    setError(null);
  }, [params.orgId]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(patch: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/organizations/${params.orgId}/billing`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save.");
        return;
      }
      setSummary(data);
      setLimitInput(
        data.limitIsOverride && data.limitUsd !== null ? String(data.limitUsd) : ""
      );
    } finally {
      setSaving(false);
    }
  }

  if (error && !summary) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <div className="card p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">{error}</p>
          <p className="mt-1 text-sm text-slate-500">
            Billing is visible to organization owners, admins and the billing role.
          </p>
        </div>
      </main>
    );
  }

  if (!summary) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <p className="text-sm text-slate-500">Loading...</p>
      </main>
    );
  }

  const pct = summary.percentUsed ?? 0;
  const over = summary.limitUsd !== null && summary.spendThisMonthUsd >= summary.limitUsd;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Billing</h1>
        <p className="text-sm text-slate-500">
          {summary.orgName} &middot; period from{" "}
          {new Date(summary.periodStart).toISOString().slice(0, 10)}
        </p>
      </header>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}

      <section className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Spend this month
            </p>
            <p className="text-2xl font-bold tabular-nums text-slate-900">
              {money(summary.spendThisMonthUsd)}
            </p>
          </div>
          <p className="text-sm text-slate-500">
            {summary.limitUsd === null
              ? "No limit on this plan"
              : `of ${money(summary.limitUsd)}${summary.limitIsOverride ? " (custom)" : ""}`}
          </p>
        </div>

        {summary.limitUsd !== null && (
          <>
            <div
              className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={Math.round(pct)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full transition-all ${
                  over ? "bg-rose-500" : pct > 80 ? "bg-amber-500" : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
            {over && (
              <p className="mt-2 text-sm font-semibold text-rose-700">
                Limit reached. Generation and chat are refused until the limit is
                raised or the month rolls over.
              </p>
            )}
          </>
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Plan</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {summary.plans.map((plan) => {
            const current = summary.planKey === plan.key;
            return (
              <button
                key={plan.key}
                disabled={saving || current}
                onClick={() => save({ plan: plan.key })}
                aria-pressed={current}
                className={`rounded-xl border p-3 text-left transition disabled:opacity-70 ${
                  current
                    ? "border-violet-400 bg-violet-50/60"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <span className="block text-sm font-bold text-slate-900">{plan.label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  {plan.monthlyCostLimitUsd === null
                    ? "No ceiling"
                    : `$${plan.monthlyCostLimitUsd} / month`}
                </span>
                <span className="mt-1 block text-[11px] text-slate-400">{plan.description}</span>
                {current && (
                  <span className="mt-2 block text-[11px] font-semibold text-violet-700">
                    Current plan
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          There is no payment provider connected. Changing a plan changes the
          spending ceiling only; nothing is charged.
        </p>
      </section>

      <section className="card space-y-4 p-5">
        <div>
          <label htmlFor="limit" className="block text-sm font-bold text-slate-900">
            Custom monthly limit
          </label>
          <p className="mb-2 text-xs text-slate-500">
            Leave blank to use the plan default. Only the Enterprise plan removes
            the ceiling entirely.
          </p>
          <div className="flex gap-2">
            <input
              id="limit"
              type="number"
              min={0}
              step="0.01"
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              placeholder={
                summary.plan.monthlyCostLimitUsd === null
                  ? "No limit"
                  : String(summary.plan.monthlyCostLimitUsd)
              }
              className="input-base flex-1"
            />
            <button
              disabled={saving}
              onClick={() =>
                save({
                  monthlyCostLimitUsd: limitInput.trim() === "" ? null : Number(limitInput),
                })
              }
              className="brand-btn rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="billingEmail" className="block text-sm font-bold text-slate-900">
            Billing email
          </label>
          <p className="mb-2 text-xs text-slate-500">
            Where invoices would go. Often not the same person as the owner.
          </p>
          <div className="flex gap-2">
            <input
              id="billingEmail"
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="accounts@example.com"
              className="input-base flex-1"
            />
            <button
              disabled={saving}
              onClick={() => save({ billingEmail: emailInput.trim() || null })}
              className="brand-btn rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-900">By workspace</h2>
        {summary.byWorkspace.length === 0 ? (
          <p className="text-sm text-slate-500">No spend this month.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {summary.byWorkspace.map((w) => (
              <li key={w.tenantId} className="flex items-center justify-between py-2">
                <span className="truncate text-sm text-slate-800">{w.name}</span>
                <span className="tabular-nums text-sm font-semibold text-slate-900">
                  {money(w.costUsd)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
