import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  organization: { findUnique: vi.fn(), update: vi.fn() },
  generationUsage: { aggregate: vi.fn(), groupBy: vi.fn() },
  tenant: { findMany: vi.fn() },
};

const authorizeOrg = vi.fn();
const require_ = vi.fn();

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../authz", () => ({ authorizeOrg: (u: string, o: string) => authorizeOrg(u, o) }));

const {
  PLANS,
  effectiveLimit,
  monthStart,
  monthToDateSpend,
  invalidateSpend,
  assertWithinBudget,
  getBillingSummary,
  updateBilling,
  isPlanKey,
  changedBillingFields,
} = await import("../billing");
const { clearMemoryCache } = await import("../cache");
const { BadRequestError, ForbiddenError, NotFoundError, PaymentRequiredError } = await import(
  "../errors"
);

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  clearMemoryCache();
  require_.mockReset();
  authorizeOrg.mockReset().mockResolvedValue({ require: require_, can: () => true });

  db.organization.findUnique.mockResolvedValue({
    id: "org-1",
    name: "Acme",
    plan: "free",
    monthlyCostLimitUsd: null,
    billingEmail: null,
  });
  db.organization.update.mockResolvedValue({});
  db.generationUsage.aggregate.mockResolvedValue({ _sum: { costUsd: "1.00" } });
  db.generationUsage.groupBy.mockResolvedValue([]);
  db.tenant.findMany.mockResolvedValue([]);
  process.env.LOG_LEVEL = "silent";
});

describe("effectiveLimit", () => {
  it("uses the plan default when there is no override", () => {
    expect(effectiveLimit({ plan: "free", monthlyCostLimitUsd: null })).toBe(5);
    expect(effectiveLimit({ plan: "pro", monthlyCostLimitUsd: null })).toBe(100);
  });

  it("treats a null override as the plan default, not as unlimited", () => {
    // Otherwise anyone could remove their own ceiling by clearing a field.
    expect(effectiveLimit({ plan: "free", monthlyCostLimitUsd: null })).not.toBeNull();
  });

  it("honours an override, including zero", () => {
    expect(effectiveLimit({ plan: "pro", monthlyCostLimitUsd: 25 })).toBe(25);
    expect(effectiveLimit({ plan: "pro", monthlyCostLimitUsd: 0 })).toBe(0);
  });

  it("is unlimited only on the enterprise plan", () => {
    expect(effectiveLimit({ plan: "enterprise", monthlyCostLimitUsd: null })).toBeNull();
  });

  it("falls back to free for a plan key that no longer exists", () => {
    // A plan removed from the catalogue must not silently become unlimited.
    expect(effectiveLimit({ plan: "legacy-unlimited", monthlyCostLimitUsd: null })).toBe(
      PLANS.free.monthlyCostLimitUsd
    );
  });
});

describe("monthStart", () => {
  it("is the first instant of the UTC month", () => {
    expect(monthStart(new Date("2026-08-04T23:30:00Z")).toISOString()).toBe(
      "2026-08-01T00:00:00.000Z"
    );
  });
});

describe("monthToDateSpend", () => {
  it("sums only this month, for this organization", async () => {
    await monthToDateSpend("org-1");

    const where = db.generationUsage.aggregate.mock.calls[0][0].where;
    expect(where.orgId).toBe("org-1");
    expect(where.createdAt.gte.getTime()).toBe(monthStart().getTime());
  });

  it("caches, so the guard does not re-aggregate on every call", async () => {
    await monthToDateSpend("org-1");
    await monthToDateSpend("org-1");

    expect(db.generationUsage.aggregate).toHaveBeenCalledTimes(1);
  });

  it("re-reads after the cache is invalidated", async () => {
    await monthToDateSpend("org-1");
    await invalidateSpend("org-1");
    await monthToDateSpend("org-1");

    expect(db.generationUsage.aggregate).toHaveBeenCalledTimes(2);
  });

  it("treats no usage as zero rather than null", async () => {
    db.generationUsage.aggregate.mockResolvedValue({ _sum: { costUsd: null } });
    expect(await monthToDateSpend("org-1")).toBe(0);
  });
});

describe("assertWithinBudget", () => {
  it("allows spend below the ceiling", async () => {
    db.generationUsage.aggregate.mockResolvedValue({ _sum: { costUsd: "4.99" } });
    await expect(assertWithinBudget("org-1")).resolves.toBeUndefined();
  });

  it("refuses once the ceiling is reached", async () => {
    db.generationUsage.aggregate.mockResolvedValue({ _sum: { costUsd: "5.00" } });
    await expect(assertWithinBudget("org-1")).rejects.toBeInstanceOf(PaymentRequiredError);
  });

  it("names the limit in the refusal, so it is actionable", async () => {
    db.generationUsage.aggregate.mockResolvedValue({ _sum: { costUsd: "9.99" } });
    await expect(assertWithinBudget("org-1")).rejects.toThrow(/\$5\.00/);
  });

  it("never refuses on an unlimited plan, and does not even count", async () => {
    db.organization.findUnique.mockResolvedValue({ plan: "enterprise", monthlyCostLimitUsd: null });

    await expect(assertWithinBudget("org-1")).resolves.toBeUndefined();
    expect(db.generationUsage.aggregate).not.toHaveBeenCalled();
  });

  it("refuses everything at a zero limit, which is how you pause an org", async () => {
    db.organization.findUnique.mockResolvedValue({ plan: "pro", monthlyCostLimitUsd: 0 });
    db.generationUsage.aggregate.mockResolvedValue({ _sum: { costUsd: null } });

    await expect(assertWithinBudget("org-1")).rejects.toBeInstanceOf(PaymentRequiredError);
  });

  it("does not block when the organization has vanished", async () => {
    // The caller is about to fail on something more specific than billing.
    db.organization.findUnique.mockResolvedValue(null);
    await expect(assertWithinBudget("org-gone")).resolves.toBeUndefined();
  });
});

describe("getBillingSummary", () => {
  it("requires org.billing.read", async () => {
    await getBillingSummary("u", "org-1");

    expect(authorizeOrg).toHaveBeenCalledWith("u", "org-1");
    expect(require_).toHaveBeenCalledWith("org.billing.read");
  });

  it("refuses a member without the capability", async () => {
    require_.mockImplementation(() => {
      throw new ForbiddenError("nope");
    });
    await expect(getBillingSummary("u", "org-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("404s for an organization that does not exist", async () => {
    db.organization.findUnique.mockResolvedValue(null);
    await expect(getBillingSummary("u", "org-x")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("reports remaining budget and percentage used", async () => {
    db.generationUsage.groupBy.mockResolvedValue([{ tenantId: "t1", _sum: { costUsd: "1.25" } }]);

    const s = await getBillingSummary("u", "org-1");

    expect(s.limitUsd).toBe(5);
    expect(s.remainingUsd).toBe(3.75);
    expect(s.percentUsed).toBe(25);
  });

  it("never reports negative remaining budget", async () => {
    db.generationUsage.groupBy.mockResolvedValue([{ tenantId: "t1", _sum: { costUsd: "50.00" } }]);
    expect((await getBillingSummary("u", "org-1")).remainingUsd).toBe(0);
  });

  it("totals from the same aggregate as the breakdown, not from the guard cache", async () => {
    // Reading the cached hot-path value here showed a total of $0.00 above a
    // breakdown listing real spend: two numbers on one screen disagreeing.
    db.generationUsage.aggregate.mockResolvedValue({ _sum: { costUsd: "0" } });
    db.generationUsage.groupBy.mockResolvedValue([
      { tenantId: "t1", _sum: { costUsd: "1.00" } },
      { tenantId: "t2", _sum: { costUsd: "0.50" } },
    ]);

    const s = await getBillingSummary("u", "org-1");

    expect(s.spendThisMonthUsd).toBe(1.5);
    expect(s.byWorkspace.reduce((n, w) => n + w.costUsd, 0)).toBe(s.spendThisMonthUsd);
  });

  it("leaves remaining and percentage null when there is no ceiling", async () => {
    db.organization.findUnique.mockResolvedValue({
      id: "org-1",
      name: "Acme",
      plan: "enterprise",
      monthlyCostLimitUsd: null,
      billingEmail: null,
    });

    const s = await getBillingSummary("u", "org-1");

    expect(s.limitUsd).toBeNull();
    expect(s.remainingUsd).toBeNull();
    expect(s.percentUsed).toBeNull();
  });

  it("breaks spend down by workspace, named and highest first", async () => {
    db.generationUsage.groupBy.mockResolvedValue([
      { tenantId: "t1", _sum: { costUsd: "1.00" } },
      { tenantId: "t2", _sum: { costUsd: "4.00" } },
    ]);
    db.tenant.findMany.mockResolvedValue([
      { id: "t1", name: "Delivery" },
      { id: "t2", name: "Presales" },
    ]);

    const s = await getBillingSummary("u", "org-1");

    expect(s.byWorkspace.map((w) => w.name)).toEqual(["Presales", "Delivery"]);
  });

  it("returns the plan catalogue so the UI does not restate it", async () => {
    const s = await getBillingSummary("u", "org-1");
    expect(s.plans.map((p) => p.key)).toEqual(["free", "pro", "enterprise"]);
  });
});

describe("updateBilling", () => {
  it("requires org.billing.manage", async () => {
    await updateBilling("u", "org-1", { plan: "pro" });
    expect(require_).toHaveBeenCalledWith("org.billing.manage");
  });

  it("rejects an unknown plan", async () => {
    await expect(updateBilling("u", "org-1", { plan: "unlimited-please" })).rejects.toBeInstanceOf(
      BadRequestError
    );
    expect(db.organization.update).not.toHaveBeenCalled();
  });

  it("rejects a negative limit", async () => {
    await expect(
      updateBilling("u", "org-1", { monthlyCostLimitUsd: -1 })
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("clears the override when given null", async () => {
    await updateBilling("u", "org-1", { monthlyCostLimitUsd: null });
    expect(db.organization.update.mock.calls[0][0].data.monthlyCostLimitUsd).toBeNull();
  });

  it("leaves untouched fields alone rather than nulling them", async () => {
    await updateBilling("u", "org-1", { plan: "pro" });

    const data = db.organization.update.mock.calls[0][0].data;
    expect(data).toEqual({ plan: "pro" });
  });

  it("clears the spend cache, since raising a limit must unblock immediately", async () => {
    // The reason somebody raises a limit is that they are blocked right now.
    await monthToDateSpend("org-1");
    await updateBilling("u", "org-1", { monthlyCostLimitUsd: 500 });
    await monthToDateSpend("org-1");

    expect(db.generationUsage.aggregate.mock.calls.length).toBeGreaterThan(1);
  });

  it("normalises an empty billing email to null", async () => {
    await updateBilling("u", "org-1", { billingEmail: "   " });
    expect(db.organization.update.mock.calls[0][0].data.billingEmail).toBeNull();
  });
});

describe("isPlanKey", () => {
  it("accepts a real plan and nothing inherited", () => {
    expect(isPlanKey("pro")).toBe(true);
    for (const key of ["constructor", "__proto__", "toString", "nope"]) {
      expect(isPlanKey(key), key).toBe(false);
    }
  });
});

describe("changedBillingFields", () => {
  it("lists field names and never their values", () => {
    // A billing email is personal data and a limit is commercially sensitive.
    expect(changedBillingFields({ plan: "pro", billingEmail: "a@b.co" })).toEqual([
      "plan",
      "billingEmail",
    ]);
  });

  it("ignores fields that were not supplied", () => {
    expect(changedBillingFields({ monthlyCostLimitUsd: undefined, plan: "free" })).toEqual([
      "plan",
    ]);
  });
});
