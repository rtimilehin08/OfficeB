import type { EarningsEvent } from "../contracts.ts";
import type { StockRef } from "../stocks.ts";
import { isDate } from "./dates.ts";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseEarnings(data: unknown, ref: StockRef): EarningsEvent[] {
  const rows = (data as { earningsCalendar?: unknown } | null)?.earningsCalendar;
  if (!Array.isArray(rows)) return [];
  const byDate = new Map<string, EarningsEvent>();
  for (const r of rows as (Record<string, unknown> | null)[]) {
    if (!r || !isDate(r.date)) continue;
    byDate.set(r.date, {
      symbol: ref.symbol,
      name: ref.name,
      date: r.date,
      time: r.hour === "bmo" ? "before open" : r.hour === "amc" ? "after close" : null,
      epsEstimate: num(r.epsEstimate),
      epsActual: num(r.epsActual),
      revenueEstimate: num(r.revenueEstimate),
      revenueActual: num(r.revenueActual),
    });
  }
  return [...byDate.values()];
}

/** Upcoming soonest first, recent newest first. A company that has already reported today counts as recent. */
export function splitEvents(events: EarningsEvent[], today: string) {
  const isPast = (e: EarningsEvent) => e.date < today || (e.date === today && e.epsActual !== null);
  const order = (a: EarningsEvent, b: EarningsEvent) =>
    a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol);
  return {
    upcoming: events.filter((e) => !isPast(e)).sort(order),
    recent: events.filter(isPast).sort((a, b) => order(b, a)),
  };
}

export function verdict(actual: number | null, estimate: number | null): "beat" | "missed" | "met" | null {
  if (actual === null || estimate === null) return null;
  return actual > estimate ? "beat" : actual < estimate ? "missed" : "met";
}

/** One line for each group of holdings that will never show up in the calendar. */
export function coverageNotes(refs: StockRef[]): string[] {
  const names = (list: StockRef[]) => [...new Set(list.map((r) => r.name))].join(", ");
  const funds = refs.filter((r) => r.kind === "fund");
  const notUS = refs.filter((r) => r.kind === "stock" && !r.finnhub);
  const notes: string[] = [];
  if (notUS.length > 0) {
    notes.push(`The free data plan covers US-listed companies only, so there are no dates here for: ${names(notUS)}.`);
  }
  if (funds.length > 0) notes.push(`Funds don't report earnings, so these are left out: ${names(funds)}.`);
  return notes;
}
