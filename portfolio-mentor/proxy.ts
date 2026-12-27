import { NextResponse, type NextRequest } from "next/server";
import { isAuthorized, isPublicPath } from "./lib/auth";

// Locks the whole site behind one password (APP_PASSWORD).
// The browser shows its own sign-in box. Any username works.
export function proxy(req: NextRequest) {
  if (isPublicPath(req.nextUrl.pathname)) return NextResponse.next();

  const password = process.env.APP_PASSWORD;
  if (!password) {
    return new NextResponse(
      "Set APP_PASSWORD in your hosting settings to open the dashboard.",
      { status: 503 },
    );
  }

  if (isAuthorized(req.headers.get("authorization"), password)) return NextResponse.next();

  return new NextResponse("Password required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Portfolio Mentor", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static/).*)"],
};
