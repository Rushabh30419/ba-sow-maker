import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, signSession, setSessionCookie } from "@/lib/auth";
import { registerSchema, validateBody } from "@/lib/validation";
import { ensurePersonalOrganization } from "@/lib/tenancy";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(registerSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const { email, password, name } = body;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const role = adminEmail && email === adminEmail ? "admin" : "user";

  const user = await prisma.user.create({
    data: { email, name, passwordHash: await hashPassword(password), role },
  });

  // Every user needs somewhere to work. A fresh account gets its own personal
  // organization with a single "Default" tenant; joining a real organization
  // happens later by invitation.
  await ensurePersonalOrganization(user.id);

  const token = await signSession({ sub: user.id, email: user.email, name: user.name });
  setSessionCookie(token);

  return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
}
