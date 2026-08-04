import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { listNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

// Polled by the navbar badge, so it is deliberately cheap: one indexed read and
// one count, both scoped to the caller.
export const GET = route({}, async ({ userId, query }) =>
  serialize(
    await listNotifications(userId, {
      unreadOnly: query.unread === "1" || query.unread === "true",
      take: query.take ? Number(query.take) : undefined,
    })
  )
);
