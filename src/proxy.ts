// Demo access gate. When DEMO_PASSWORD is set (the app is exposed through a public tunnel), every page and API call
// needs HTTP basic auth (any user name, that password). Unset = open, as in local development.
// The CREEM webhook stays open: `creem listen` calls it on localhost and the route checks the CREEM signature itself.
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  const pw = process.env.DEMO_PASSWORD;
  if (!pw || req.nextUrl.pathname.startsWith("/api/creem/webhook")) return NextResponse.next();
  const h = req.headers.get("authorization") ?? "";
  if (h.startsWith("Basic ")) {
    const [, given] = atob(h.slice(6)).split(":");
    if (given === pw) return NextResponse.next();
  }
  return new NextResponse("auth required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="primordial"' } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
