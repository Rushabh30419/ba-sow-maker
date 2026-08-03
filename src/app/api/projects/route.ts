import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId, UnauthorizedError } from "@/lib/auth";
import { createProjectSchema, validateBody } from "@/lib/validation";
import { resolveTenantScope } from "@/lib/tenancy";
import { readableTenantIds } from "@/lib/project-access";
import {
  decodeCursor,
  encodeCursor,
  DEFAULT_PAGE_SIZE,
} from "@/lib/pagination";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function GET(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return unauthorized();
  }
  const cursor = req.nextUrl.searchParams.get("cursor") || undefined;
  const limit = Math.min(
    100,
    Math.max(1, Number(req.nextUrl.searchParams.get("limit")) || DEFAULT_PAGE_SIZE)
  );

  let cursorWhere: { updatedAt?: { lt: Date }; OR?: [{ updatedAt: { lt: Date } }, { updatedAt: Date; id: { lt: string } }] } | undefined;
  if (cursor) {
    const c = decodeCursor(cursor);
    if (c) {
      const ts = new Date(c.createdAt);
      cursorWhere = {
        OR: [
          { updatedAt: { lt: ts } },
          { updatedAt: ts, id: { lt: c.id } },
        ],
      };
    }
  }

  // Visibility is tenant membership, not row ownership. A user with only a
  // personal organization sees exactly what they saw before multi-tenancy.
  // readableTenantIds also covers organization admins, who reach every
  // workspace in their organization without being a member of it.
  const tenantIds = await readableTenantIds(userId);
  const requestedTenant = req.nextUrl.searchParams.get("tenantId");
  if (requestedTenant && !tenantIds.includes(requestedTenant)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const projects = await prisma.project.findMany({
    where: {
      tenantId: requestedTenant ? requestedTenant : { in: tenantIds },
      ...(cursorWhere || {}),
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { steps: { select: { stepKey: true, version: true } } },
  });

  const hasMore = projects.length > limit;
  const data = hasMore ? projects.slice(0, limit) : projects;
  const nextCursor = hasMore
    ? encodeCursor({ createdAt: data[data.length - 1].updatedAt, id: data[data.length - 1].id })
    : null;

  return NextResponse.json({
    projects: serialize(data),
    nextCursor,
  });
}

export async function POST(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (e) {
    if (e instanceof UnauthorizedError) return unauthorized();
    throw e;
  }

  const raw = await req.json().catch(() => null);
  if (!raw) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });

  let body;
  try {
    body = validateBody(createProjectSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // Creating in a tenant the caller is not a member of is refused here.
  const scope = await resolveTenantScope(userId, body.tenantId);

  const project = await prisma.project.create({
    data: {
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      userId,
      name: body.name,
      clientName: body.clientName || null,
      requirements: body.requirements || null,
      provider: body.provider || null,
      model: body.model || null,
      logoUrl: body.logoUrl || null,
      status: "draft",
    },
  });

  return NextResponse.json({ project: serialize(project) }, { status: 201 });
}
