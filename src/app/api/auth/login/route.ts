import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, signSession, setSessionCookie } from "@/lib/auth";
import { loginSchema, validateBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(loginSchema, raw);
  } catch {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  const { email, password } = body;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  const token = await signSession({ sub: user.id, email: user.email, name: user.name });
  setSessionCookie(token);

  return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
}
