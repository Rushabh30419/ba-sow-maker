import { prisma } from "./prisma";
import { authorizeTenant } from "./authz";
import { resolveTenantScope } from "./tenancy";

// ─────────────────────────────────────────────────────────────────────────────
//  Workspace dashboard.
//
//  Every figure is aggregated in the database rather than derived from a page
//  of rows in the browser. The home page previously counted its stats from
//  whatever `GET /api/projects` happened to return, which is one page of 25, so
//  the numbers silently stopped being true past the first page.
//
//  Everything is scoped to one workspace. Cost and token figures additionally
//  require `usage.read`, so a CONTRIBUTOR sees their workspace's activity
//  without seeing what it spends.
// ─────────────────────────────────────────────────────────────────────────────

export interface DashboardCounts {
  projects: number;
  projectsDraft: number;
  projectsInProgress: number;
  projectsCompleted: number;
  deliverables: number;
  documents: number;
  documentsIndexed: number;
  chatMessages: number;
  members: number;
}

export interface DashboardUsage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  generations: number;
}

export interface DashboardActivity {
  id: string;
  action: string;
  actorName: string | null;
  targetType: string | null;
  createdAt: Date;
}

export interface DashboardRecentProject {
  id: string;
  name: string;
  clientName: string | null;
  status: string;
  updatedAt: Date;
  stepCount: number;
}

export interface WorkspaceDashboard {
  tenant: { id: string; name: string; orgId: string; orgName: string };
  viewer: { orgRole: string; tenantRole: string | null; canSeeUsage: boolean };
  counts: DashboardCounts;
  /** Null when the viewer lacks `usage.read`. */
  usageThisMonth: DashboardUsage | null;
  usageAllTime: DashboardUsage | null;
  activeJobs: { id: string; projectId: string; status: string; createdAt: Date }[];
  recentProjects: DashboardRecentProject[];
  recentActivity: DashboardActivity[];
}

function startOfMonth(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** A project with no generated steps is a draft; one with all of them is done. */
function classify(
  projects: { status: string; _count: { steps: number } }[],
  enabledTypeCount: number
) {
  let draft = 0;
  let inProgress = 0;
  let completed = 0;

  for (const p of projects) {
    if (p.status === "completed") {
      completed++;
    } else if (p._count.steps === 0) {
      draft++;
    } else if (enabledTypeCount > 0 && p._count.steps >= enabledTypeCount) {
      completed++;
    } else {
      inProgress++;
    }
  }

  return { draft, inProgress, completed };
}

export async function getWorkspaceDashboard(
  userId: string,
  tenantId?: string | null
): Promise<WorkspaceDashboard> {
  // No workspace given means the caller's active one, which is what the home
  // page wants; an explicit id is verified against membership either way.
  const resolved = tenantId
    ? { tenantId }
    : { tenantId: (await resolveTenantScope(userId)).tenantId };

  const ctx = await authorizeTenant(userId, resolved.tenantId);
  const canSeeUsage = ctx.can("usage.read");

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: ctx.tenantId! },
    select: {
      id: true,
      name: true,
      orgId: true,
      organization: { select: { name: true } },
      _count: { select: { memberships: true } },
    },
  });

  const where = { tenantId: tenant.id };

  const [
    projects,
    enabledTypeCount,
    deliverables,
    documents,
    documentsIndexed,
    chatMessages,
    activeJobs,
    recentProjects,
    recentActivity,
  ] = await Promise.all([
    prisma.project.findMany({
      where,
      select: { status: true, _count: { select: { steps: true } } },
    }),
    prisma.documentType.count({ where: { enabled: true } }),
    prisma.projectStep.count({ where: { project: where } }),
    prisma.document.count({ where }),
    prisma.document.count({ where: { ...where, status: "ready" } }),
    prisma.chatMessage.count({ where: { context: where } }),
    prisma.generationJob.findMany({
      where: { ...where, status: { in: ["queued", "running"] } },
      select: { id: true, projectId: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.project.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: {
        id: true,
        name: true,
        clientName: true,
        status: true,
        updatedAt: true,
        _count: { select: { steps: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        action: true,
        targetType: true,
        createdAt: true,
        actor: { select: { name: true, email: true } },
      },
    }),
  ]);

  const buckets = classify(projects, enabledTypeCount);

  let usageThisMonth: DashboardUsage | null = null;
  let usageAllTime: DashboardUsage | null = null;

  if (canSeeUsage) {
    const [month, all] = await Promise.all([
      prisma.generationUsage.aggregate({
        where: { ...where, createdAt: { gte: startOfMonth() } },
        _sum: { inputTokens: true, outputTokens: true, costUsd: true },
        _count: true,
      }),
      prisma.generationUsage.aggregate({
        where,
        _sum: { inputTokens: true, outputTokens: true, costUsd: true },
        _count: true,
      }),
    ]);

    const shape = (a: typeof month): DashboardUsage => ({
      inputTokens: a._sum.inputTokens ?? 0,
      outputTokens: a._sum.outputTokens ?? 0,
      // Decimal is not JSON-serialisable in a way the client can add up.
      costUsd: Number(a._sum.costUsd ?? 0),
      generations: a._count,
    });

    usageThisMonth = shape(month);
    usageAllTime = shape(all);
  }

  return {
    tenant: {
      id: tenant.id,
      name: tenant.name,
      orgId: tenant.orgId,
      orgName: tenant.organization.name,
    },
    viewer: {
      orgRole: ctx.orgRole,
      tenantRole: ctx.tenantRole,
      canSeeUsage,
    },
    counts: {
      projects: projects.length,
      projectsDraft: buckets.draft,
      projectsInProgress: buckets.inProgress,
      projectsCompleted: buckets.completed,
      deliverables,
      documents,
      documentsIndexed,
      chatMessages,
      members: tenant._count.memberships,
    },
    usageThisMonth,
    usageAllTime,
    activeJobs,
    recentProjects: recentProjects.map((p) => ({
      id: p.id,
      name: p.name,
      clientName: p.clientName,
      status: p.status,
      updatedAt: p.updatedAt,
      stepCount: p._count.steps,
    })),
    recentActivity: recentActivity.map((a) => ({
      id: String(a.id),
      action: a.action,
      actorName: a.actor?.name ?? a.actor?.email ?? null,
      targetType: a.targetType,
      createdAt: a.createdAt,
    })),
  };
}
