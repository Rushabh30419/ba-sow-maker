import { prisma } from "./prisma";
import { logger } from "./logger";
import type { NextRequest } from "next/server";

// ─────────────────────────────────────────────────────────────────────────────
//  Audit log.
//
//  Append-only record of privileged and state-changing actions. Writing an
//  audit entry must never break the action it describes, so every failure is
//  logged and swallowed. The log is a record, not a control.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Dotted action names. Kept as a union so a typo becomes a compile error rather
 * than an audit trail with two spellings of the same event.
 */
export type AuditAction =
  // Authentication
  | "auth.login"
  | "auth.login_failed"
  | "auth.logout"
  | "auth.logout_all"
  | "auth.registered"
  | "auth.password_changed"
  | "auth.tenant_switched"
  // Tenancy
  | "org.created"
  | "org.updated"
  | "org.deleted"
  | "org.billing_changed"
  | "tenant.created"
  | "tenant.updated"
  | "tenant.deleted"
  | "tenant.settings_changed"
  | "member.invited"
  | "member.joined"
  | "member.removed"
  | "member.role_changed"
  // Content
  | "project.created"
  | "project.updated"
  | "project.deleted"
  | "document.uploaded"
  | "document.deleted"
  | "chat.context_created"
  | "chat.context_deleted"
  | "step.updated"
  | "step.restored"
  | "step.deleted"
  | "export.generated"
  // Users
  | "user.profile_updated"
  | "user.email_changed"
  // Administration
  | "admin.user_role_changed"
  | "admin.user_status_changed"
  | "admin.user_deleted"
  | "admin.settings_changed"
  | "admin.prompt_changed"
  | "admin.pricing_changed";

export interface AuditEntry {
  action: AuditAction;
  actorId?: string | null;
  orgId?: string | null;
  tenantId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  /** Request the action came from, used to capture IP and user agent. */
  req?: NextRequest | Request | null;
}

function clientIp(req: NextRequest | Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip");
}

/**
 * Record an audited action. Never throws: a failure here is logged at error
 * level and the caller continues.
 */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: entry.action,
        actorId: entry.actorId ?? null,
        orgId: entry.orgId ?? null,
        tenantId: entry.tenantId ?? null,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        metadata: (entry.metadata ?? undefined) as never,
        ip: entry.req ? clientIp(entry.req) : null,
        userAgent: entry.req?.headers.get("user-agent")?.slice(0, 500) ?? null,
      },
    });
  } catch (e) {
    logger.error("audit write failed", {
      action: entry.action,
      actorId: entry.actorId,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}
