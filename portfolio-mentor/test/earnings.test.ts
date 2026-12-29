import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { loadEarnings } from "../lib/earnings/index.ts";
import { addDays, daysBetween, isDate, londonToday } from "../lib/earnings/dates.ts";
import { buildIcs, googleCalendarUrl } from "../lib/earnings/ics.ts";
import { parseEarnings, splitEvents, verdict } from "../lib/earnings/parse.ts";
import { toStockRef } from "../lib/stocks.ts";
import type { PortfolioContext } from "../lib/context.ts";
import type { EarningsEvent } from "../lib/contracts.ts";

const event = (over: Partial<EarningsEvent> = {}): EarningsEvent => ({
  symbol: "NVDA", name: "NVIDIA", date: "2026-12-31", time: "after close",
  epsEstimate: 0.9, epsActual: null, revenueEstimate: 41.5e9, revenueActual: null, ...over,
});
const NVDA = toStockRef("NVDA_US_EQ", "NVIDIA");
const MSFT = toStockRef("MSFT_US_EQ", "Microsoft");
const RR = toStockRef("RRl_EQ", "Rolls-Royce Holdings");
const VUSA = toStockRef("VUSAl_EQ", "Vanguard S&P 500 UCITS ETF");
const ctx = (refs: PortfolioContext["refs"], sample = false) => ({ refs, sample }) as PortfolioContext;

function setKey(t: TestContext, value: string) {
  const before = process.env.FINNHUB_API_KEY;
  process.env.FINNHUB_API_KEY = value;
  t.after(() => {
    if (before === undefined) delete process.env.FINNHUB_API_KEY;
    else process.env.FINNHUB_API_KEY = before;
  });
}

test("dates", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(daysBetween("2026-03-28", "2026-03-30"), 2); // across the clock change
  assert.equal(londonToday(new Date("2026-06-30T23:30:00Z")), "2026-07-01");
  assert.deepEqual(["2026-02-30", "2026-2-3", null, "2026-02-28"].map(isDate), [false, false, false, true]);
});

test("Finnhub rows are read and bad ones dropped", () => {
  const rows = [
    { symbol: "NVDA", date: "2026-02-25", hour: "amc", epsEstimate: 0.9, epsActual: null, revenueEstimate: 1e9 },
    { symbol: "NVDA", date: "soon", hour: "bmo" },
    null,
    { symbol: "NVDA", date: "2026-05-20", hour: "", epsEstimate: "1.0" },
  ];
  const got = parseEarnings({ earningsCalendar: rows }, NVDA);
  assert.deepEqual(got.map((e) => [e.date, e.time, e.epsEstimate, e.revenueActual]), [
    ["2026-02-25", "after close", 0.9, null],
    ["2026-05-20", null, null, null],
  ]);
  assert.deepEqual(parseEarnings({ earningsCalendar: null }, NVDA), []);
});

test("events split into upcoming and recent", () => {
  const { upcoming, recent } = splitEvents(
    [
      event({ date: "2026-05-03" }),
      event({ date: "2026-05-01" }),
      event({ symbol: "DONE", date: "2026-05-01", epsActual: 1 }),
      event({ date: "2026-04-01" }),
    ],
    "2026-05-01",
  );
  assert.deepEqual(upcoming.map((e) => e.date), ["2026-05-01", "2026-05-03"]);
  assert.deepEqual(recent.map((e) => e.date), ["2026-05-01", "2026-04-01"]);
  assert.deepEqual([verdict(-1, -2), verdict(1, 2), verdict(1, 1), verdict(null, 1)], ["beat", "missed", "met", null]);
});

test("calendar file follows RFC 5545", () => {
  const nasty = event({ name: "Müller, Söhne; \\ Co\r\nEND:VCALENDAR 🚀" + "é".repeat(80) });
  const ics = buildIcs([nasty], true, new Date("2026-01-02T03:04:05.678Z"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n|\r[^\n]/.test(ics), "only CRLF line ends");
  for (const line of ics.split("\r\n")) {
    assert.ok(Buffer.byteLength(line) <= 75, line);
    assert.ok(!line.includes("\uFFFD"));
  }
  const lines = ics.replaceAll("\r\n ", "").split("\r\n");
  assert.equal(lines.filter((l) => l === "END:VCALENDAR").length, 1, "a name can't inject lines");
  assert.ok(lines.includes("DTSTAMP:20260102T030405Z"));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20261231"));
  assert.ok(lines.includes("DTEND;VALUE=DATE:20270101"));
  assert.ok(lines.some((l) => l.startsWith("SUMMARY:SAMPLE: Müller\\, Söhne\\; \\\\ Co\\nEND:VCALENDAR 🚀")));
  const uid = (now: string) => buildIcs([event()], false, new Date(now)).match(/UID:.*/)![0];
  assert.equal(uid("2026-01-01"), uid("2026-02-01"));
});

test("Google link is an all-day event", () => {
  const u = new URL(googleCalendarUrl(event(), false));
  assert.equal(u.searchParams.get("dates"), "20261231/20270101");
  assert.equal(u.searchParams.get("text"), "NVIDIA (NVDA) earnings, after close");
  assert.match(new URL(googleCalendarUrl(event(), true)).searchParams.get("text")!, /^SAMPLE: /);
});

test("sample earnings make no calls", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("no network in sample mode"));
  const { calendar, complete } = await loadEarnings(ctx([NVDA, RR, VUSA], true));
  assert.deepEqual([calendar.source, complete, calendar.upcoming.length, calendar.recent.length], ["sample", true, 3, 2]);
  assert.match(calendar.notes.join(), /Rolls-Royce.*Vanguard/);
});

test("a missing key or a failed source is never a complete calendar", async (t) => {
  setKey(t, "");
  const noKey = await loadEarnings(ctx([NVDA]));
  assert.deepEqual([noKey.calendar.source, noKey.complete], ["unavailable", false]);
  assert.match(noKey.calendar.notes[0]!, /FINNHUB_API_KEY/);
  assert.equal((await loadEarnings(ctx([RR, VUSA]))).complete, true); // nothing to look up

  process.env.FINNHUB_API_KEY = "test";
  const reply = (msftStatus: number) => async (url: unknown) =>
    String(url).includes("symbol=MSFT")
      ? new Response("{}", { status: msftStatus })
      : Response.json({ earningsCalendar: [{ date: addDays(londonToday(), 5), hour: "bmo" }] });
  const mock = t.mock.method(globalThis, "fetch", reply(500));
  const partial = await loadEarnings(ctx([NVDA, MSFT]));
  assert.deepEqual([partial.calendar.source, partial.calendar.upcoming.length, partial.complete], ["live", 1, false]);
  assert.match(partial.calendar.notes[0]!, /Microsoft/);

  mock.mock.mockImplementation(reply(403)); // not on the free plan: lasting, so the feed goes on
  assert.equal((await loadEarnings(ctx([NVDA, MSFT]))).complete, true);
  assert.equal((await loadEarnings(ctx([MSFT]))).complete, false);
});
