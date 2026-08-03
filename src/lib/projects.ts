import type { Prisma, Project } from "@prisma/client";
import { prisma } from "./prisma";
import { resolveTenantScope } from "./tenancy";
import { requireProjectAccess, readableTenantIds } from "./project-access";
import { authorizeTenant } from "./authz";
import { ForbiddenError, BadRequestError } from "./errors";
import { decodeCursor, encodeCursor, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./pagination";

// ─────────────────────────────────────────────────────────────────────────────
//  Project service.
//
//  The project routes are the oldest in the codebase and kept their logic in
//  the handlers while organizations, tenants and users moved to services. This
//  is that logic, in one place, so listing rules and the delete cascade are
//  stated once rather than per endpoint.
//
//  Authorisation is not repeated here: requireProjectAccess (see
//  project-access.ts) is the single gate, and every function below goes through
//  it or through resolveTenantScope for creation.
// ─────────────────────────────────────────────────────────────────────────────

export interface ListProjectsOptions {
  cursor?: string;
  limit?: number;
  /** Restrict to one workspace. Verified against the caller's access. */
  tenantId?: string;
  /** Matches project name or client name, case-insensitively. */
  search?: string;
  /** "draft" | "in_progress" | "completed", or omitted for all. */
  status?: string;
}

export interface ProjectListItem {
  id: string;
  name: string;
  clientName: string | null;
  status: string;
  tenantId: string;
  updatedAt: Date;
  createdAt: Date;
  steps: { stepKey: string; version: number }[];
}

export interface ProjectPage {
  projects: ProjectListItem[];
  nextCursor: string | null;
  /** Workspaces the caller can read, so the client can offer a filter. */
  tenantIds: string[];
}

/**
 * Projects the caller can read, newest activity first.
 *
 * Visibility is workspace membership, never row ownership. `readableTenantIds`
 * covers both ladders, including organization admins who reach every workspace
 * in their organization without being a member of it.
 */
export async function listProjects(
  userId: string,
  options: ListProjectsOptions = {}
): Promise<ProjectPage> {
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, options.limit || DEFAULT_PAGE_SIZE));
  const tenantIds = await readableTenantIds(userId);

  if (options.tenantId && !tenantIds.includes(options.tenantId)) {
    throw new ForbiddenError("You do not have access to this workspace.");
  }

  // Nothing readable: return an empty page rather than querying for `in: []`.
  if (tenantIds.length === 0) {
    return { projects: [], nextCursor: null, tenantIds };
  }

  const search = options.search?.trim();

  // Keyset pagination on (updatedAt, id). The id tiebreak matters: several
  // projects touched in the same millisecond would otherwise page erratically.
  let cursorWhere: Prisma.ProjectWhereInput | undefined;
  if (options.cursor) {
    const c = decodeCursor(options.cursor);
    if (c) {
      const ts = new Date(c.createdAt);
      cursorWhere = {
        OR: [{ updatedAt: { lt: ts } }, { updatedAt: ts, id: { lt: c.id } }],
      };
    }
  }

  const where: Prisma.ProjectWhereInput = {
    tenantId: options.tenantId ? options.tenantId : { in: tenantIds },
    ...(options.status ? { status: options.status } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { clientName: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(cursorWhere ?? {}),
  };

  const rows = await prisma.project.findMany({
    where,
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: {
      id: true,
      name: true,
      clientName: true,
      status: true,
      tenantId: true,
      updatedAt: true,
      createdAt: true,
      steps: { select: { stepKey: true, version: true } },
    },
  });

  const hasMore = rows.length > limit;
  const projects = hasMore ? rows.slice(0, limit) : rows;
  const last = projects[projects.length - 1];

  return {
    projects,
    nextCursor: hasMore && last ? encodeCursor({ createdAt: last.updatedAt, id: last.id }) : null,
    tenantIds,
  };
}

export interface CreateProjectInput {
  name: string;
  clientName?: string;
  requirements?: string;
  provider?: string;
  model?: string;
  logoUrl?: string;
  tenantId?: string;
}

/**
 * Create a project in a workspace the caller can write to.
 *
 * Without a tenantId the caller's active workspace is used, which keeps every
 * existing client working. With one, membership is verified and the capability
 * checked, so a VIEWER cannot create even in a workspace they can see.
 */
export async function createProject(
  userId: string,
  input: CreateProjectInput
): Promise<Project> {
  const scope = await resolveTenantScope(userId, input.tenantId);

  // resolveTenantScope proves membership; this proves the role allows writing.
  const ctx = await authorizeTenant(userId, scope.tenantId);
  ctx.require("project.create");

  return prisma.project.create({
    data: {
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      userId,
      name: input.name,
      clientName: input.clientName || null,
      requirements: input.requirements || null,
      provider: input.provider || null,
      model: input.model || null,
      logoUrl: input.logoUrl || null,
      status: "draft",
    },
  });
}

export async function getProject(userId: string, projectId: string) {
  await requireProjectAccess(userId, projectId, "project.read");

  return prisma.project.findUnique({
    where: { id: projectId },
    include: { steps: { orderBy: { createdAt: "asc" } } },
  });
}

export type UpdateProjectInput = Partial<{
  name: string;
  clientName: string | null;
  requirements: string | null;
  focusNote: string | null;
  provider: string | null;
  model: string | null;
  logoUrl: string | null;
  status: string;
}>;

export async function updateProject(
  userId: string,
  projectId: string,
  patch: UpdateProjectInput
): Promise<{ project: Project; changed: string[] }> {
  await requireProjectAccess(userId, projectId, "project.update");

  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) data[key] = value;
  }
  if (Object.keys(data).length === 0) {
    throw new BadRequestError("Nothing to update.");
  }

  const project = await prisma.project.update({
    where: { id: projectId },
    data: data as Prisma.ProjectUpdateInput,
  });

  // Field names only. Requirements can run to hundreds of kilobytes and may
  // contain client confidential material; an audit trail records that a change
  // happened, not the content of it.
  return { project, changed: Object.keys(data) };
}

/**
 * Delete a project and everything under it.
 *
 * Cascades through steps, versions, documents, chunks, chat contexts, messages
 * and generation jobs. The name is returned so the audit entry can record what
 * was destroyed, which the id alone cannot once the row is gone.
 */
export async function deleteProject(
  userId: string,
  projectId: string
): Promise<{ name: string; tenantId: string; orgId: string; stepCount: number }> {
  const { project } = await requireProjectAccess(userId, projectId, "project.delete");

  const stepCount = await prisma.projectStep.count({ where: { projectId } });
  await prisma.project.delete({ where: { id: projectId } });

  return {
    name: project.name,
    tenantId: project.tenantId,
    orgId: project.orgId,
    stepCount,
  };
}
