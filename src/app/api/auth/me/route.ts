import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }
  const fullUser = await import("@/lib/prisma").then((m) =>
    m.prisma.user.findUnique({
      where: { id: (user as Record<string, unknown>).sub as string },
      select: { id: true, email: true, name: true, role: true },
    })
  );
  return NextResponse.json({ user: fullUser });
}
