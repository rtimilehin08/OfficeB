import { loadContext } from "@/lib/context";
import { loadEarnings } from "@/lib/earnings";
import { buildIcs } from "@/lib/earnings/ics";

export const dynamic = "force-dynamic";

// proxy.ts has already checked the token.
export async function GET() {
  try {
    const ctx = await loadContext();
    const { calendar, complete } = await loadEarnings(ctx);
    if (complete) {
      const events = [...calendar.recent].reverse().concat(calendar.upcoming);
      return new Response(buildIcs(events, ctx.sample, new Date()), {
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": 'inline; filename="earnings.ics"',
          "Cache-Control": "private, no-store",
        },
      });
    }
  } catch {
    // Falls through to the 503.
  }
  // Never answer with missing events: Google would delete them from the calendar. After an error it keeps them.
  return new Response("The earnings calendar is not available right now. Try again later.", {
    status: 503,
    headers: { "Retry-After": "3600", "Cache-Control": "no-store" },
  });
}
