import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { SESSION_COOKIE } from "@/lib/auth-constants";

// Routes that do NOT require a session.
//
// Listed individually rather than by an /api/auth/ prefix: most endpoints under
// that path (me, tenant, password, sessions) are session-only, and a blanket
// prefix would wave them through here. They would still be rejected by the
// route handler itself, but defence belongs at both layers.
const PUBLIC_PATHS = ["/", "/login", "/register", "/invitations/accept"];
const PUBLIC_APIS = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout", // must clear the cookie even when the session is invalid
  "/api/admin/seed",
  "/api/health",
];

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (PUBLIC_APIS.includes(pathname)) return true;
  return false;
}

async function hasValidSession(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
    await jwtVerify(token, secret);
    return true;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const authed = await hasValidSession(req);

  // Logged-in users hitting login/register go to dashboard.
  if (authed && (pathname === "/login" || pathname === "/register")) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  if (isPublic(pathname) || authed) {
    return NextResponse.next();
  }

  // Unauthenticated API calls get a clean 401 instead of an HTML redirect.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", req.url);
  loginUrl.searchParams.set("next", "/dashboard");
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Run on everything except Next internals and static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.svg|.*\\.(?:png|jpg|jpeg|gif|svg|ico|css|js|woff2?)$).*)"],
};
