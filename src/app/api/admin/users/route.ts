import { adminRoute } from "@/lib/api";
import { listUsersQuerySchema } from "@/lib/validation";
import { listUsers } from "@/lib/users";
import { BadRequestError } from "@/lib/errors";

export const dynamic = "force-dynamic";

/**
 * Platform administrator view of every account.
 *
 * The old PATCH on this collection endpoint (which took a userId in the body)
 * is gone; role and status changes now live on /api/admin/users/[id], where the
 * target is in the path and cannot be confused with the caller.
 */
export const GET = adminRoute({}, async ({ query }) => {
  const parsed = listUsersQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues.map((i) => i.message).join("; "));
  }
  return listUsers(parsed.data);
});
