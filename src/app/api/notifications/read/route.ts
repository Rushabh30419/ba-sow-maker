import { route } from "@/lib/api";
import { markRead } from "@/lib/notifications";
import { markNotificationsReadSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

// No ids means "mark everything read". An id belonging to somebody else simply
// matches nothing, since the update is scoped by user in the same statement.
export const POST = route<Record<string, string>, { ids?: string[] }>(
  { body: markNotificationsReadSchema },
  async ({ userId, body }) => markRead(userId, body.ids)
);
