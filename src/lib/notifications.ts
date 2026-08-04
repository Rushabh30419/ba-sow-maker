import { prisma } from "./prisma";
import { logger } from "./logger";

// ─────────────────────────────────────────────────────────────────────────────
//  Notifications.
//
//  In-app only, and pull rather than push: the badge polls. Everything that
//  generates a notification here is something the user started and then walked
//  away from, so "it is there when they come back" is the whole requirement,
//  and a poll costs one indexed query.
//
//  notify() never throws. A notification is a side effect of an action, never
//  the point of it: failing a completed generation run because its notification
//  could not be written would be absurd.
// ─────────────────────────────────────────────────────────────────────────────

export const NOTIFICATION_TYPES = [
  "job.completed",
  "job.failed",
  "document.failed",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  /** Relative path within this app. */
  link?: string | null;
  orgId?: string | null;
  tenantId?: string | null;
}

export async function notify(input: NotifyInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title.slice(0, 200),
        body: input.body?.slice(0, 1000) ?? null,
        link: safeLink(input.link),
        orgId: input.orgId ?? null,
        tenantId: input.tenantId ?? null,
      },
    });
  } catch (e) {
    logger.error("could not write notification", {
      userId: input.userId,
      type: input.type,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

/**
 * Keep a link relative and inside this app.
 *
 * The notification body is rendered as a link in the navbar. Everything writing
 * one today is server-side, but "the destination is always this app" is a
 * property worth enforcing at the door rather than trusting every future caller
 * to remember.
 */
export function safeLink(link?: string | null): string | null {
  if (!link) return null;
  // Reject a scheme, a protocol-relative URL, or anything not rooted at /.
  if (!link.startsWith("/") || link.startsWith("//")) return null;
  return link.slice(0, 500);
}

export interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}

export async function listNotifications(
  userId: string,
  options: { unreadOnly?: boolean; take?: number } = {}
): Promise<{ notifications: NotificationView[]; unreadCount: number }> {
  const take = Math.min(Math.max(options.take ?? 20, 1), 100);

  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, ...(options.unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        link: true,
        readAt: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return { notifications, unreadCount };
}

/**
 * Mark notifications read.
 *
 * Scoped by userId in the same statement, so an id belonging to somebody else
 * simply matches nothing. There is no lookup to 404 on and nothing is revealed
 * either way.
 */
export async function markRead(
  userId: string,
  ids?: string[]
): Promise<{ updated: number }> {
  const { count } = await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
      ...(ids && ids.length > 0 ? { id: { in: ids } } : {}),
    },
    data: { readAt: new Date() },
  });
  return { updated: count };
}
