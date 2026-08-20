import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

/**
 * Next 16's "proxy" file convention (formerly middleware).
 *
 * Gates every request on the shared-password session cookie (the whole app
 * is one protected area - there is no public page). Runs before any Server
 * Component or Server Action, so a missing cookie can never reach data.
 *
 * A missing AUTH_SECRET locks everyone out rather than letting everyone
 * in: verifySessionToken returns false without one.
 */
/**
 * Passes the path on to the app as a request header: the root layout has no
 * other way to know which route is rendering, and it needs that to leave
 * the nav off the login page.
 */
function withPathname(request: NextRequest, pathname: string) {
  const headers = new Headers(request.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // The only route outside the gate: a k8s probe can't log in.
  if (pathname === "/api/health") {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const authenticated = await verifySessionToken(
    token,
    process.env.AUTH_SECRET ?? "",
  );

  if (pathname === "/login") {
    if (authenticated) {
      return NextResponse.redirect(new URL("/today", request.url));
    }
    return withPathname(request, pathname);
  }

  if (authenticated) {
    return withPathname(request, pathname);
  }

  const loginUrl = new URL("/login", request.url);
  // Where to go after signing in - only ever a path of this app, never an
  // absolute URL from the request, so it can't be pointed elsewhere.
  if (pathname !== "/") {
    loginUrl.searchParams.set("next", `${pathname}${search}`);
  }
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Everything except Next's own assets and the favicon. The login route
  // is handled above (it needs to know whether you're already signed in),
  // and Server Actions POST to their page's own path, so they're covered
  // by the same gate.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
