import type { EarningsCalendar, EarningsEvent } from "../contracts.ts";
import type { PortfolioContext } from "../context.ts";
import { finnhub, hasFinnhub } from "../sources/finnhub.ts";
import { mapLimit, SourceError } from "../sources/http.ts";
import { addDays, londonToday } from "./dates.ts";
import { coverageNotes, parseEarnings, splitEvents } from "./parse.ts";
import { sampleEvents } from "./sample.ts";

export interface EarningsResult {
  calendar: EarningsCalendar;
  /** False when a source failed, so some dates may be missing. The calendar feed must not publish then. */
  complete: boolean;
}

export async function loadEarnings(ctx: PortfolioContext): Promise<EarningsResult> {
  const today = londonToday();
  const notes = coverageNotes(ctx.refs);
  if (ctx.sample) {
    return { calendar: { source: "sample", ...splitEvents(sampleEvents(today), today), notes }, complete: true };
  }

  const seen = new Set<string>();
  const stocks = ctx.refs.filter((r) => {
    if (r.kind !== "stock" || !r.finnhub || seen.has(r.finnhub)) return false;
    seen.add(r.finnhub);
    return true;
  });
  const unavailable = (note: string): EarningsResult => ({
    calendar: { source: "unavailable", upcoming: [], recent: [], notes: [note, ...notes] },
    complete: false,
  });
  if (stocks.length === 0) {
    return { calendar: { source: "live", upcoming: [], recent: [], notes }, complete: true };
  }
  if (!hasFinnhub()) {
    return unavailable("Add a free FINNHUB_API_KEY in your hosting settings to see earnings dates.");
  }

  const from = addDays(today, -45);
  const to = addDays(today, 90);
  const answers = await mapLimit(stocks, 4, async (ref): Promise<EarningsEvent[] | "not covered"> => {
    try {
      return parseEarnings(await finnhub.earnings(ref.finnhub!, from, to), ref);
    } catch (err) {
      // A refusal for one stock is lasting. Treating it as a fault would block the calendar feed for good.
      if (err instanceof SourceError && (err.status === 403 || err.status === 404)) return "not covered";
      throw err;
    }
  });

  const names = (test: (a: (typeof answers)[number]) => boolean) =>
    stocks.filter((_, i) => test(answers[i]!)).map((s) => s.name);
  const failed = names((a) => a === null);
  const refused = names((a) => a === "not covered");
  if (failed.length + refused.length === stocks.length) {
    return unavailable("Finnhub did not give any earnings dates. Try again soon, and check FINNHUB_API_KEY if it keeps happening.");
  }
  if (failed.length > 0) notes.unshift(`Finnhub did not answer for: ${failed.join(", ")}. Try again in a minute.`);
  if (refused.length > 0) notes.push(`Finnhub's free plan has no earnings dates for: ${refused.join(", ")}.`);

  const events = answers.flatMap((a) => (Array.isArray(a) ? a : []));
  return {
    calendar: { source: "live", ...splitEvents(events, today), notes },
    complete: failed.length === 0,
  };
}

export async function getEarnings(ctx: PortfolioContext): Promise<EarningsCalendar> {
  return (await loadEarnings(ctx)).calendar;
}
