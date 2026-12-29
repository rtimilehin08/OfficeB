import type { DataSource } from "../contracts.ts";
import type { PortfolioContext } from "../context.ts";
import { londonToday } from "../earnings/dates.ts";
import { getEarnings } from "../earnings/index.ts";
import { fetchJson } from "../sources/http.ts";
import { currenciesFor, fromEarnings, merge, parseWeek, rateMeetings, sampleWeek, type CalendarEvent } from "./parse.ts";

// Forex Factory's own weekly export. It allows 2 downloads in 5 minutes, so it is kept for 3 hours.
// Its terms ban republishing the data. Get permission before other people use this app.
const WEEK_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";

// After a failure, wait before asking again, so a page that refreshes itself stays under the limit.
const REST = 10 * 60_000;
let failedAt = -REST;

export interface CalendarData {
  source: DataSource;
  events: CalendarEvent[];
  notes: string[];
}

export async function getEconomicEvents(ctx: PortfolioContext): Promise<{ week: CalendarEvent[]; failed: boolean }> {
  if (ctx.sample) return { week: sampleWeek(londonToday()), failed: false };
  if (Date.now() - failedAt < REST) return { week: [], failed: true };
  try {
    const data = await fetchJson<unknown>(WEEK_URL, { sourceName: "Forex Factory", revalidate: 3 * 3600 });
    return { week: parseWeek(data, currenciesFor(ctx.refs)), failed: !Array.isArray(data) };
  } catch {
    failedAt = Date.now();
    return { week: [], failed: true };
  }
}

/** Never throws. The interest rate days are built in, so the calendar is never empty. */
export async function getCalendar(ctx: PortfolioContext): Promise<CalendarData> {
  const [{ week, failed }, earnings] = await Promise.all([getEconomicEvents(ctx), getEarnings(ctx)]);
  const notes = [
    ...(failed ? ["Forex Factory did not answer, so this week's economic news is missing. Try again later."] : []),
    ...(earnings.source === "unavailable" ? earnings.notes.slice(0, 1) : []),
  ];
  return {
    source: ctx.sample ? "sample" : "live",
    events: merge(week, rateMeetings(currenciesFor(ctx.refs)), fromEarnings([...earnings.recent, ...earnings.upcoming])),
    notes,
  };
}
