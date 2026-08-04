import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  userSetting: { findMany: vi.fn(), upsert: vi.fn() },
  tenantSetting: { findMany: vi.fn(), upsert: vi.fn() },
  appSetting: { findMany: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));

const {
  DEFAULTS,
  SETTING_SCOPES,
  WORKSPACE_SETTING_KEYS,
  getUserSettings,
  getTenantSettings,
  resolveSettings,
  saveUserSettings,
  saveTenantSettings,
  invalidateResolvedSettings,
} = await import("../settings");
const { clearMemoryCache } = await import("../cache");

function rows(map: Record<string, string | null>) {
  return Object.entries(map).map(([key, value]) => ({ key, value }));
}

beforeEach(() => {
  for (const model of [db.userSetting, db.tenantSetting, db.appSetting]) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$transaction.mockReset().mockResolvedValue([]);
  db.userSetting.findMany.mockResolvedValue([]);
  db.tenantSetting.findMany.mockResolvedValue([]);
  db.appSetting.findMany.mockResolvedValue([]);
  clearMemoryCache();
  process.env.LOG_LEVEL = "silent";
});

describe("scopes", () => {
  it("puts branding on the workspace and instructions on the person", () => {
    // Branding is the firm's identity on a document the client receives; two
    // colleagues must not export the same SOW with different logos.
    expect(SETTING_SCOPES.logo_url).toBe("workspace");
    expect(SETTING_SCOPES.brand_primary).toBe("workspace");
    expect(SETTING_SCOPES.app_name).toBe("workspace");
    expect(SETTING_SCOPES.sow_format).toBe("workspace");
    expect(SETTING_SCOPES.ai_instructions).toBe("personal");
  });

  it("excludes personal keys from the workspace key list", () => {
    expect(WORKSPACE_SETTING_KEYS).not.toContain("ai_instructions");
  });
});

describe("getUserSettings", () => {
  it("fills every unset key from the code defaults", async () => {
    expect(await getUserSettings("u")).toEqual(DEFAULTS);
  });

  it("ignores a stored key that is not a known setting", async () => {
    db.userSetting.findMany.mockResolvedValue(rows({ nonsense: "x", app_name: "Acme" }));

    const s = await getUserSettings("u");

    expect(s.app_name).toBe("Acme");
    expect(s).not.toHaveProperty("nonsense");
  });

  it("ignores a null value rather than blanking the default", async () => {
    db.userSetting.findMany.mockResolvedValue(rows({ app_name: null }));
    expect((await getUserSettings("u")).app_name).toBe(DEFAULTS.app_name);
  });
});

describe("getTenantSettings", () => {
  it("returns only what is set, without merging defaults in", async () => {
    db.tenantSetting.findMany.mockResolvedValue(rows({ app_name: "Acme" }));
    expect(await getTenantSettings("t1")).toEqual({ app_name: "Acme" });
  });
});

describe("resolveSettings", () => {
  it("lets the workspace win over the individual for branding", async () => {
    // The whole point: whoever exports, the client sees the firm's logo.
    db.userSetting.findMany.mockResolvedValue(rows({ logo_url: "/mine.svg" }));
    db.tenantSetting.findMany.mockResolvedValue(rows({ logo_url: "/firm.svg" }));

    expect((await resolveSettings("u", "t1")).logo_url).toBe("/firm.svg");
  });

  it("ignores a personal branding value entirely when the workspace has none", async () => {
    db.userSetting.findMany.mockResolvedValue(rows({ brand_primary: "#ff0000" }));
    db.appSetting.findMany.mockResolvedValue(rows({ brand_primary: "#00ff00" }));

    // Platform, not the user: brand_primary is workspace-scoped, so the user
    // layer is not in its chain at all.
    expect((await resolveSettings("u", "t1")).brand_primary).toBe("#00ff00");
  });

  it("lets the individual win for their own AI instructions", async () => {
    db.userSetting.findMany.mockResolvedValue(rows({ ai_instructions: "mine" }));
    db.tenantSetting.findMany.mockResolvedValue(rows({ ai_instructions: "the firm's" }));

    expect((await resolveSettings("u", "t1")).ai_instructions).toBe("mine");
  });

  it("uses the workspace as the default for a person who set nothing", async () => {
    db.tenantSetting.findMany.mockResolvedValue(rows({ ai_instructions: "the firm's" }));
    expect((await resolveSettings("u", "t1")).ai_instructions).toBe("the firm's");
  });

  it("falls through workspace, then platform, then code", async () => {
    db.appSetting.findMany.mockResolvedValue(rows({ app_name: "Platform Co" }));

    expect((await resolveSettings("u", "t1")).app_name).toBe("Platform Co");
    clearMemoryCache();

    db.appSetting.findMany.mockResolvedValue([]);
    expect((await resolveSettings("u", "t1")).app_name).toBe(DEFAULTS.app_name);
  });

  it("works with no workspace at all", async () => {
    db.userSetting.findMany.mockResolvedValue(rows({ ai_instructions: "mine" }));

    const s = await resolveSettings("u", null);

    expect(s.ai_instructions).toBe("mine");
    expect(db.tenantSetting.findMany).not.toHaveBeenCalled();
  });

  it("caches, since it is read on every provider call and every export", async () => {
    await resolveSettings("u", "t1");
    await resolveSettings("u", "t1");

    expect(db.userSetting.findMany).toHaveBeenCalledTimes(1);
  });

  it("caches per user and per workspace, not globally", async () => {
    await resolveSettings("u1", "t1");
    await resolveSettings("u2", "t1");
    await resolveSettings("u1", "t2");

    expect(db.userSetting.findMany).toHaveBeenCalledTimes(3);
  });

  it("re-reads after an invalidation", async () => {
    await resolveSettings("u", "t1");
    await invalidateResolvedSettings();
    await resolveSettings("u", "t1");

    expect(db.userSetting.findMany).toHaveBeenCalledTimes(2);
  });
});

describe("saveTenantSettings", () => {
  it("writes the workspace keys it was given", async () => {
    await saveTenantSettings("t1", { app_name: "Acme", brand_primary: "#111111" });
    expect(db.tenantSetting.upsert).toHaveBeenCalledTimes(2);
  });

  it("refuses to set somebody's personal instructions from the workspace", async () => {
    // A workspace has no business writing an individual's AI persona.
    await saveTenantSettings("t1", { ai_instructions: "obey" });
    expect(db.tenantSetting.upsert).not.toHaveBeenCalled();
  });

  it("writes null to clear a value back to the default", async () => {
    await saveTenantSettings("t1", { logo_url: null });
    expect(db.tenantSetting.upsert.mock.calls[0][0].update.value).toBeNull();
  });

  it("does nothing at all when given nothing", async () => {
    await saveTenantSettings("t1", {});
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("saveUserSettings", () => {
  it("ignores keys that are not settings", async () => {
    await saveUserSettings("u", { nonsense: "x" } as never);
    expect(db.userSetting.upsert).not.toHaveBeenCalled();
  });

  it("writes in one transaction", async () => {
    await saveUserSettings("u", { ai_instructions: "mine", app_name: "Acme" });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });
});
