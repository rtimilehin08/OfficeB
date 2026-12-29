import { test } from "node:test";
import assert from "node:assert/strict";
import type { AgentReport, EarningsCalendar, Fundamentals, NewsDigest, Suggestion } from "../lib/contracts.ts";
import { SECTOR_FUNDS } from "../lib/markets/info.ts";
import { breakdown } from "../lib/reports/breakdown.ts";
import { buildAfternoon, buildMonthly, buildMorning, earningsWithin } from "../lib/reports/emails.ts";
import { isReportKind } from "../lib/reports/kinds.ts";
import { moveFromChart, moveFromQuote } from "../lib/reports/moves.ts";
import { chooseSectors, PICK_SECTORS, rotate, scoreStock, sectorOf, toPick } from "../lib/reports/score.ts";
import { samplePositions, sampleSummary } from "../lib/sample-data.ts";
import type { PortfolioSnapshot } from "../lib/types.ts";

const now = new Date("2026-07-15T15:10:00Z"); // a Wednesday
const monday = new Date("2026-07-13T15:10:00Z");
const snapshot: PortfolioSnapshot = {
  summary: sampleSummary, positions: samplePositions, source: "sample", fetchedAt: now.toISOString(),
};
const portfolio = breakdown({ snapshot });
const agent = (suggestions: Suggestion[] = []): AgentReport => ({ source: "live", suggestions, notes: [] });
const earnings: EarningsCalendar = { source: "live", upcoming: [], recent: [], notes: [] };
const news: NewsDigest = { source: "live", days: 1, taggedBy: "ai", company: [], world: [], notes: [] };
const heavy: Suggestion = { symbol: "NVDA", name: "NVIDIA", action: "sell", urgency: "high", headline: "Too big", reasons: ["45%"] };

const numbers = (over: Partial<Fundamentals> = {}): Fundamentals => ({
  source: "live", symbol: "ABC", name: "Abc", sector: null, currency: "USD", price: 50, dayChangePercent: 0,
  marketCapMillions: 1, pe: 15, priceToSales: 1, priceToBook: 1, revenueGrowth: 12, epsGrowth: 5, netMargin: 25,
  debtToEquity: 0.2, dividendYield: 0, week52High: 100, week52Low: 40, analysts: { buy: 8, hold: 2, sell: 0 }, ...over,
});

test("breakdown adds up and finds best and worst", () => {
  assert.equal(portfolio.best?.symbol, "RR");
  assert.equal(portfolio.worst?.symbol, "TSLA");
  for (const split of [portfolio.byKind, portfolio.byMarket]) {
    assert.ok(Math.abs(split.reduce((s, x) => s + x.percent, 0) - 100) < 1e-9);
  }
  assert.deepEqual(portfolio.byKind.map((k) => k.label), ["Single companies", "Funds"]);
  const empty = breakdown({ snapshot: { ...snapshot, positions: [] } });
  assert.deepEqual([empty.best, empty.worst, empty.rows.length], [null, null, 0]);
});

test("email text from feeds is escaped and unsafe links are dropped", () => {
  const story = {
    id: "1", symbol: "NVDA", title: "<script>x</script>", url: "javascript:alert(1)", publisher: "P\"",
    publishedAt: now.toISOString(), reason: "<b>r</b>", knockOn: null, tone: "bearish" as const,
  };
  const good = { ...story, id: "2", tone: "bullish" as const, title: "Up", url: "https://a.com/?a=1&b=\"2" };
  const { html, text, subject } = buildMorning({
    sample: false, now, portfolio, agent: agent(), earnings, news: { ...news, company: [story, good], world: [story] },
  });
  assert.ok(!html.includes("<script") && !html.includes("<b>r") && !html.includes("javascript:"));
  assert.ok(!text.includes("javascript:"));
  assert.ok(html.includes("https://a.com/?a=1&amp;b=%222"));
  assert.ok(html.indexOf("Good news") < html.indexOf("Bad news"), "good news first");
  assert.ok(text.includes("No clearly good or bad news today for: "));
  assert.ok(!subject.includes("SAMPLE"));
});

test("sample emails say so", () => {
  const e = buildMorning({ sample: true, now, portfolio, agent: agent(), earnings, news });
  assert.match(e.subject, /^\[SAMPLE\] /);
  assert.match(e.text, /made-up/);
});

test("afternoon alert stays quiet unless today is unusual", () => {
  const at = (percent: number | null) => [{ symbol: "NVDA", name: "NVIDIA", percent }];
  const build = (percent: number | null, s: Suggestion[] = [], when = now) =>
    buildAfternoon({ sample: false, now: when, moves: at(percent), agent: agent(s), notes: [] });
  assert.equal(build(4.9), null);
  assert.equal(build(null), null);
  assert.match(build(-5)!.text, /NVDA: Down 5\.0%/);
  // A lasting warning is repeated weekly, not daily.
  assert.equal(build(1, [heavy]), null);
  assert.equal(build(null, [heavy]), null);
  assert.match(build(1, [heavy], monday)!.subject, /Alert: NVDA/);
  // If today's price could not be checked, the warning is not held back.
  assert.ok(buildAfternoon({ sample: false, now, moves: [], agent: agent([heavy]), notes: [] }));
  assert.equal(build(1, [{ ...heavy, urgency: "normal" }], monday), null);
});

test("monthly report has every section and survives empty data", () => {
  const pick = toPick(numbers(), PICK_SECTORS[0]!, scoreStock(numbers())!, 4.2);
  const markets = { source: "live" as const, fearGreed: null, indexes: [], sectors: [], notes: ["No prices."] };
  const e = buildMonthly({
    sample: false, now, portfolio, agent: agent([heavy]), earnings, picks: { picks: [pick], notes: [] }, markets,
  });
  for (const part of ["Your holdings".toUpperCase(), "Best: RR", "United Kingdom", "Cash ready", "Risk:", "No prices."]) {
    assert.ok(e.text.includes(part), part);
  }
  const empty = breakdown({ snapshot: { ...snapshot, positions: [] } });
  assert.ok(buildMonthly({
    sample: false, now, portfolio: empty, agent: agent(), earnings, picks: { picks: [], notes: [] }, markets,
  }).html);
});

test("earnings window includes both ends", () => {
  const ev = (date: string) => ({
    symbol: "A", name: "A", date, time: null, epsEstimate: null, epsActual: null, revenueEstimate: null, revenueActual: null,
  });
  const got = earningsWithin(["2026-07-23", "2026-07-22", "2026-07-15", "2026-07-14"].map(ev), now, 7);
  assert.deepEqual(got.map((x) => x.date), ["2026-07-15", "2026-07-22"]);
});

test("price moves count only if the market traded today", () => {
  const t = Date.parse("2026-07-15T14:55:00Z") / 1000;
  const day = 86_400;
  assert.equal(moveFromQuote({ dp: 6, t }, now), 6);
  assert.equal(moveFromQuote({ dp: 6, t: t - day }, now), null);
  assert.equal(moveFromQuote({ dp: null, t }, now), null);
  const chart = (time: number) => ({
    chart: { result: [{
      meta: { regularMarketPrice: 110, regularMarketTime: time },
      timestamp: [t - 2 * day, t - day, t],
      indicators: { quote: [{ close: [100, null, 109] }] },
    }] },
  });
  assert.equal(moveFromChart(chart(t), now), 10);
  assert.equal(moveFromChart(chart(t - day), now), null);
  assert.equal(moveFromChart({ chart: { result: null } }, now), null);
});

test("sectors: held ones are skipped and the strongest month leads", () => {
  assert.equal(sectorOf({ symbol: "NVDA", market: "US" }), "XLK");
  assert.equal(sectorOf({ symbol: "BA", market: "UK" }), "XLI");
  assert.equal(sectorOf({ symbol: "ZZZ", market: "US" }, "Hotels, Restaurants & Leisure"), "XLY");
  assert.equal(sectorOf({ symbol: "ZZZ", market: "US" }, "Consumer products"), "XLP");
  assert.equal(sectorOf({ symbol: "ZZZ", market: "US" }, "Communications Equipment"), "XLK");
  assert.equal(sectorOf({ symbol: "ZZZ", market: "UK" }), null);
  const trend = (symbol: string, month: number | null) => ({ symbol, name: symbol, price: 1, day: 0, week: 0, month, points: [] });
  const got = chooseSectors(new Set(["XLK"]), [trend("XLK", 9), trend("XLE", 5), trend("XLU", 7), trend("XLB", null)]);
  assert.deepEqual(got.slice(0, 2).map((s) => s.etf), ["XLU", "XLE"]);
  assert.equal(got.length, 10);
  for (const s of PICK_SECTORS) assert.equal(s.name, SECTOR_FUNDS.find((f) => f.symbol === s.etf)?.name);
});

test("score is transparent, and thin data gives no score", () => {
  assert.equal(scoreStock(numbers())?.score, 10);
  assert.equal(scoreStock(numbers({ pe: 60, revenueGrowth: -3, netMargin: -5, debtToEquity: 4, analysts: { buy: 1, hold: 9, sell: 0 } }))?.score, 0);
  assert.equal(scoreStock(numbers({ pe: null, revenueGrowth: null, netMargin: null })), null);
  assert.equal(scoreStock(numbers({ debtToEquity: 9 }), true)?.score, 10);
  const pick = toPick(numbers({ debtToEquity: 4 }), PICK_SECTORS[0]!, scoreStock(numbers({ debtToEquity: 4 }))!, null);
  assert.match(pick.risk, /debt is 4\.0 times/);
  assert.ok(!pick.why.some((w) => w.includes("debt")));
});

test("the companies checked change each month", () => {
  const list = ["A", "B", "C", "D", "E"];
  const july = rotate(list, 3, now);
  assert.equal(new Set(july).size, 3);
  assert.notDeepEqual(july, rotate(list, 3, new Date("2026-08-15T00:00:00Z")));
});

test("only the three known emails are accepted", () => {
  assert.equal(isReportKind("monthly"), true);
  assert.equal(isReportKind("toString"), false);
  assert.equal(isReportKind({ kind: "morning" }), false);
});
