// Edge-safe constants shared by middleware and the (Node-only) auth module.
// Keeping these here means middleware never imports bcryptjs/prisma.
export const SESSION_COOKIE = "ba_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
