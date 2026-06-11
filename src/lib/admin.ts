import { prisma } from "./prisma";

export async function requireAdmin(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === "admin";
}

export function isAdmin(role: string | null | undefined): boolean {
  return role === "admin";
}
