import { NextResponse, type NextRequest } from "next/server";
import { calendarToken, isAuthorized, isCronAuthorized, isPublicPath, safeEqual } from "./lib/auth";

// Locks the whole site behind one password (APP_PASSWORD).
// The browser shows its own sign-in box. Any username works.
export async function proxy(req: NextRequest) {
  if (isPublicPath(req.nextUrl.pathname)) return NextResponse.next();

  // Vercel's scheduler signs in with CRON_SECRET instead of the password.
  if (
    req.nextUrl.pathname.startsWith("/api/cron/") &&
    isCronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)
  ) {
    return NextResponse.next();
  }

  const password = process.env.APP_PASSWORD;
  if (!password) {
    return new NextResponse(
      "Set APP_PASSWORD in your hosting settings to open the dashboard.",
      { status: 503 },
    );
  }

  // Google Calendar can't type a password, so the calendar link carries its own secret.
  if (req.nextUrl.pathname === "/api/calendar.ics") {
    const token = req.nextUrl.searchParams.get("token");
    if (token && safeEqual(token, await calendarToken(password))) return NextResponse.next();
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
