import { addDays, isDate, londonToday } from "../earnings/dates.ts";
import type { EarningsEvent } from "../contracts.ts";
import type { StockRef } from "../stocks.ts";
import { BOE_2027, FED_2027 } from "./meetings.ts";
import { explain } from "./explain.ts";

export interface CalendarEvent {
  id: string;
  /** YYYY-MM-DD in London. */
  date: string;
  /** HH:MM in London. Null for a whole day or an unknown time. */
  time: string | null;
  kind: "economy" | "holiday" | "earnings";
  importance: "high" | "medium";
  place: string;
  title: string;
  what: string;
  effect: string;
  forecast: string | null;
  previous: string | null;
}

export const PLACES: Record<string, string> = { USD: "US", GBP: "UK", EUR: "Europe" };

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Forex Factory's weekly file. Only big and medium events for the places the owner invests in are kept. */
export function parseWeek(data: unknown, currencies: ReadonlySet<string>): CalendarEvent[] {
  if (!Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).flatMap((e, i) => {
    const title = text(e?.title, 120);
    const country = text(e?.country, 5);
    const at = new Date(typeof e?.date === "string" ? e.date : NaN);
    const impact = e?.impact;
    if (!title || !country || !currencies.has(country) || !PLACES[country] || Number.isNaN(at.getTime())) return [];
    if (impact !== "High" && impact !== "Medium" && impact !== "Holiday") return [];
    const holiday = impact === "Holiday";
    return [{
      id: `ff-${i}`,
      date: londonToday(at),
      time: holiday ? null : at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }),
      kind: holiday ? "holiday" as const : "economy" as const,
      importance: impact === "High" ? "high" as const : "medium" as const,
      place: PLACES[country],
      title,
      ...(holiday
        ? { what: "Markets there may be closed or quiet.", effect: "Orders you place may wait until the next working day." }
        : explain(title)),
      forecast: text(e.forecast, 20),
      previous: text(e.previous, 20),
    }];
  });
}

export function rateMeetings(currencies: ReadonlySet<string>): CalendarEvent[] {
  const make = (dates: string[], currency: string, bank: string): CalendarEvent[] =>
    !currencies.has(currency) ? [] : dates.map((date) => ({
      id: `rates-${currency}-${date}`, date, time: null, kind: "economy", importance: "high", place: PLACES[currency]!,
      title: `${bank} interest rate decision`, ...explain("rate decision"), forecast: null, previous: null,
    }));
  return [...make(FED_2027, "USD", "US Federal Reserve"), ...make(BOE_2027, "GBP", "Bank of England")];
}

export function fromEarnings(events: EarningsEvent[]): CalendarEvent[] {
  return events.map((e) => ({
    id: `results-${e.symbol}-${e.date}`, date: e.date, time: null, kind: "earnings", importance: "high", place: e.symbol,
    title: `${e.name} results${e.time ? `, ${e.time}` : ""}`,
    what: "The company says how much it sold and earned.",
    effect: `Your ${e.symbol} shares could jump or drop that day.`,
    forecast: e.epsEstimate === null ? null : `${e.epsEstimate.toFixed(2)} profit per share`, previous: null,
  }));
}

/** The weekly file has the exact time, so it replaces our own entry for the same rate decision. */
export function merge(week: CalendarEvent[], meetings: CalendarEvent[], results: CalendarEvent[]): CalendarEvent[] {
  const decided = new Set(week.filter((e) => /federal funds rate|official bank rate/i.test(e.title)).map((e) => e.place + e.date));
  return [...week, ...meetings.filter((m) => !decided.has(m.place + m.date)), ...results]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}

/** Big events from today, soonest first. */
export function comingUp(events: CalendarEvent[], today: string, days: number): CalendarEvent[] {
  return events.filter((e) => e.importance === "high" && e.date >= today && e.date <= addDays(today, days));
}

/** US news moves most markets, and the account is in pounds, so those two always count. */
export function currenciesFor(refs: StockRef[]): Set<string> {
  return new Set(["USD", "GBP", ...(refs.some((r) => r.market === "EU") ? ["EUR"] : [])]);
}

export function sampleWeek(today: string): CalendarEvent[] {
  const make = (days: number, time: string, title: string, forecast: string, previous: string, place = "US"): CalendarEvent => ({
    id: `sample-${days}-${title}`, date: addDays(today, days), time, kind: "economy", importance: "high", place, title,
    ...explain(title), forecast, previous,
  });
  return [
    make(0, "13:30", "Core CPI m/m", "0.3%", "0.2%"),
    make(1, "07:00", "GDP m/m", "0.1%", "0.0%", "UK"),
    make(2, "13:30", "Non-Farm Employment Change", "140K", "119K"),
  ];
}

export interface MonthCell {
  date: string;
  day: number;
  events: CalendarEvent[];
}

/** "2027-02" from the address, or this month. */
export function parseMonth(value: string | string[] | undefined, today: string): string {
  return typeof value === "string" && isDate(`${value}-01`) ? value : today.slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** Weeks start on Monday. Null pads the first week. */
export function monthCells(month: string, events: CalendarEvent[]): (MonthCell | null)[] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const [y, m] = month.split("-").map(Number) as [number, number];
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (first.getUTCDay() + 6) % 7;
  return [
    ...Array.from({ length: pad }, () => null),
    ...Array.from({ length: count }, (_, i) => {
      const date = `${month}-${String(i + 1).padStart(2, "0")}`;
      return { date, day: i + 1, events: events.filter((e) => e.date === date) };
    }),
  ];
}

/** Opens Google Calendar with an all-day event filled in. */
export function googleLink(e: CalendarEvent): string {
  const day = (d: string) => d.replaceAll("-", "");
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: `${e.time ? `${e.time} ` : ""}${e.place}: ${e.title}`,
    dates: `${day(e.date)}/${day(addDays(e.date, 1))}`,
    details: `${e.what} ${e.effect}`,
  })}`;
}
