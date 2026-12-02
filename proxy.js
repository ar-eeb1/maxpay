import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import { USER_ROLES } from "@/lib/userRoles";

function isAllowedApiRequest(pathname, method, role) {
  if (role === USER_ROLES.ADMIN) return true;

  if (
    /^\/api\/collections\/[^/]+$/.test(pathname) &&
    method === "GET" &&
    [USER_ROLES.RECOVERY_OFFICER, USER_ROLES.CUSTOMER].includes(role)
  ) {
    return true;
  }

  if (
    /^\/api\/collections\/[^/]+\/payments$/.test(pathname) &&
    method === "POST" &&
    role === USER_ROLES.RECOVERY_OFFICER
  ) {
    return true;
  }

  if (
    pathname === "/api/transactionType" &&
    method === "GET" &&
    role === USER_ROLES.RECOVERY_OFFICER
  ) {
    return true;
  }

  if (
    pathname === "/api/offline-snapshot" &&
    method === "GET" &&
    role === USER_ROLES.RECOVERY_OFFICER
  ) {
    return true;
  }

  if (
    pathname === "/api/collections" &&
    method === "GET" &&
    role === USER_ROLES.RECOVERY_OFFICER
  ) {
    return true;
  }

  return (
    /^\/api\/receipts\/[^/]+$/.test(pathname) &&
    method === "GET" &&
    [USER_ROLES.RECOVERY_OFFICER, USER_ROLES.CUSTOMER].includes(role)
  );
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  if (
    pathname === "/sign-in" ||
    pathname.startsWith("/api/auth/") ||
    ["/sw.js", "/offline.html", "/manifest.webmanifest"].includes(pathname)
  ) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  if (!token?.role) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set(
      "callbackUrl",
      `${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(signInUrl);
  }

  if (token.role === USER_ROLES.ADMIN) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    if (isAllowedApiRequest(pathname, request.method, token.role)) {
      return NextResponse.next();
    }
    return NextResponse.json({ error: "You do not have access to this resource." }, { status: 403 });
  }

  if (pathname === "/" || pathname === "/sign-in") {
    return NextResponse.redirect(new URL("/users-collections", request.url));
  }
  if (
    pathname === "/users-collections" ||
    /^\/receipt\/[^/]+$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  return NextResponse.redirect(new URL("/users-collections", request.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
