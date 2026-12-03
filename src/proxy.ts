// Demo access gate. When DEMO_PASSWORD (or data/demo-password.txt) is set (the app is exposed through a public tunnel), every page and API call
// needs HTTP basic auth (any user name, that password). Unset = open, as in local development.
// The CREEM webhook stays open: `creem listen` calls it on localhost and the route checks the CREEM signature itself.
import fs from "node:fs";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  let pw = process.env.DEMO_PASSWORD;
  try {
    pw ||= fs.readFileSync("data/demo-password.txt", "utf8").trim(); // set without a restart (git-ignored data/)
  } catch {}
  // Local calls (scripts, creem listen) use Host localhost; tunnel traffic arrives with the public host name.
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host") ?? "");
  if (!pw || local || req.nextUrl.pathname.startsWith("/api/creem/webhook")) return NextResponse.next();
  const h = req.headers.get("authorization") ?? "";
  if (h.startsWith("Basic ")) {
    const [, given] = atob(h.slice(6)).split(":");
    if (given === pw) return NextResponse.next();
  }
  return new NextResponse("auth required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="primordial"' } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
