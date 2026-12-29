import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTicker, emptyFundamentals, mapFundamentals, mapInsiders, mapPeers } from "../lib/compare/map.ts";
import { compareStocks, pickAlternatives, type Measure } from "../lib/compare/verdict.ts";
import { findAlternatives, getFundamentals, getInsiders, getPeers, SAMPLE_SYMBOLS } from "../lib/compare/index.ts";
import { companySize } from "../lib/compare/size.ts";
import { samplePositions } from "../lib/sample-data.ts";
import { toStockRef } from "../lib/stocks.ts";
import type { Fundamentals } from "../lib/contracts.ts";

const make = (symbol: string, over: Partial<Fundamentals> = {}): Fundamentals =>
  ({ ...emptyFundamentals(symbol), source: "live", ...over });
const measure = (a: Fundamentals, b: Fundamentals, key: Measure["key"]) =>
  compareStocks(a, b).measures.find((m) => m.key === key)!;

test("tickers are checked strictly", () => {
  assert.equal(parseTicker(" brk.b "), "BRK.B");
  for (const bad of ["", "A B", "<script>", "ABCDEFGHIJK", ["AAPL"], undefined]) assert.equal(parseTicker(bad), null);
});

test("Finnhub answers map to our fields", () => {
  const f = mapFundamentals("XYZ", {
    quote: { c: 10, dp: 1.5, pc: 9.85, h: 11, l: 9 },
    profile: { name: "Xyz Inc", currency: "USD", finnhubIndustry: "Retail", marketCapitalization: 500 },
    metrics: { metric: {
      peTTM: 20, psTTM: 2, pbAnnual: 3, revenueGrowthTTMYoy: 12.5, epsGrowthTTMYoy: -4, netProfitMarginTTM: 8,
      "totalDebt/totalEquityQuarterly": 1.5, currentDividendYieldTTM: 0.6, "52WeekHigh": 12, "52WeekLow": 7,
    } },
    recommendations: [
      { period: "2026-10-01", strongBuy: 9, buy: 9, hold: 9, sell: 9, strongSell: 9 },
      { period: "2026-11-01", strongBuy: 1, buy: 2, hold: 3, sell: 4, strongSell: 5 },
    ],
  });
  assert.deepEqual(f, {
    source: "live", symbol: "XYZ", name: "Xyz Inc", sector: "Retail", currency: "USD", price: 10, dayChangePercent: 1.5,
    marketCapMillions: 500, pe: 20, priceToSales: 2, priceToBook: 3, revenueGrowth: 12.5, epsGrowth: -4, netMargin: 8,
    debtToEquity: 1.5, dividendYield: 0.6, week52High: 12, week52Low: 7, analysts: { buy: 3, hold: 3, sell: 9 },
  });
});

test("missing parts become null, and an unknown ticker is unavailable", () => {
  const partial = mapFundamentals("XYZ", { quote: null, metrics: { metric: { peTTM: -5, psTTM: 2 } } });
  assert.deepEqual([partial.source, partial.price, partial.pe, partial.priceToSales], ["live", null, null, 2]);
  const unknown = mapFundamentals("NOPE", {
    quote: { c: 0, dp: null, pc: 0, h: 0, l: 0 }, profile: {}, metrics: { metric: {} }, recommendations: [],
  });
  assert.deepEqual(unknown, emptyFundamentals("NOPE"));
});

test("peers leave out the stock itself and junk", () => {
  assert.deepEqual(mapPeers("AAPL", ["AAPL", "DELL", "DELL", 5, "bad ticker"]), ["DELL"]);
  assert.deepEqual(mapPeers("AAPL", { error: "x" }), []);
});

test("insiders count only recent open-market trades", () => {
  const t = (transactionCode: string, change: number, transactionDate: string) =>
    ({ name: "A", share: 1, transactionPrice: 1, transactionCode, change, transactionDate });
  const data = [t("P", 100, "2026-11-02"), t("S", -300, "2026-11-05"), t("A", 999, "2026-11-09"), t("S", -50, "2026-01-01")];
  assert.deepEqual(mapInsiders("X", { data }, "2026-10-01"),
    { symbol: "X", buys: 1, sells: 1, netShares: -200, latest: "2026-11-05" });
  assert.equal(mapInsiders("X", {}, "2026-10-01"), null);
});

test("value uses profit, or sales when one company made a loss", () => {
  const a = make("A", { pe: 10, priceToSales: 5, netMargin: 10 });
  assert.equal(measure(a, make("B", { pe: 20, netMargin: 10 }), "value").winner, "a");
  assert.equal(measure(a, make("B", { pe: 10.5, netMargin: 10 }), "value").winner, "tie");
  for (const pe of [null, -8]) {
    const m = measure(a, make("B", { pe, priceToSales: 2, netMargin: -30 }), "value");
    assert.equal(m.winner, "b");
    assert.match(m.note!, /B made a loss/);
    assert.equal(m.b, "2.0x sales");
  }
});

test("missing figures are not judged, and bank debt is left alone", () => {
  const r = compareStocks(make("A"), make("B"));
  assert.equal(r.overall, "unknown");
  assert.ok(r.measures.every((m) => m.winner === "unknown"));
  assert.equal(measure(make("A", { debtToEquity: 1, sector: "Banking" }), make("B", { debtToEquity: 3 }), "debt").winner, "unknown");
  assert.equal(measure(make("A", { debtToEquity: -2 }), make("B", { debtToEquity: 3 }), "debt").winner, "unknown");
});

test("the summary gives both sides and no promises", async () => {
  const [a, b] = await Promise.all([getFundamentals("NVDA", true), getFundamentals("INTC", true)]);
  const r = compareStocks(a, b);
  assert.equal(r.overall, "a");
  const text = r.summary.join(" ");
  assert.match(text, /In favour of NVDA/);
  assert.match(text, /In favour of INTC: value for money/);
  assert.match(text, /Neither share is certain to rise/);
  assert.equal(compareStocks(b, a).overall, "b");
});

test("alternatives must be cheaper and hold up on growth or margin", () => {
  const base = make("A", { pe: 30, netMargin: 20, revenueGrowth: 10 });
  const picks = pickAlternatives(base, [
    make("GOOD", { pe: 15, netMargin: 18, revenueGrowth: 2 }),
    make("BEST", { pe: 20, netMargin: 25, revenueGrowth: 12 }),
    make("DEAR", { pe: 29, netMargin: 40, revenueGrowth: 40 }),
    make("WEAK", { pe: 5, netMargin: 1, revenueGrowth: 0 }),
    make("LOSS", { pe: null, priceToSales: 1, netMargin: -5, revenueGrowth: 50 }),
    make("BLANK", { pe: 5 }),
  ]);
  assert.deepEqual(picks.map((p) => p.symbol), ["BEST", "GOOD"]);
  assert.ok(picks[1]!.reasons.some((r) => r.startsWith("Downside: Sales growth")));
});

test("sample data covers the sample holdings at the same prices, without the network", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("network used"));
  for (const p of samplePositions) {
    const { symbol } = toStockRef(p.instrument.ticker, p.instrument.name);
    const f = await getFundamentals(symbol, true);
    assert.deepEqual([f.source, f.price, f.currency], ["sample", p.currentPrice, p.instrument.currency]);
  }
  for (const s of SAMPLE_SYMBOLS) {
    assert.ok((await getPeers(s, true)).every((p) => SAMPLE_SYMBOLS.includes(p) && p !== s));
  }
  assert.equal((await getFundamentals("constructor", true)).source, "unavailable");
  assert.equal(await getInsiders("RR", true), null);
  assert.deepEqual((await findAlternatives("MSFT", true))!.map((x) => x.symbol), ["GOOGL"]);
});

test("one failed live call leaves the rest", async (t) => {
  const before = process.env.FINNHUB_API_KEY;
  process.env.FINNHUB_API_KEY = "test";
  t.after(() => {
    if (before === undefined) delete process.env.FINNHUB_API_KEY;
    else process.env.FINNHUB_API_KEY = before;
  });
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.includes("/quote") ? Response.json({ c: 50, dp: 1 }) : new Response("no", { status: 500 }));
  const f = await getFundamentals("AAPL", false);
  assert.deepEqual([f.source, f.price, f.pe, f.analysts], ["live", 50, null, null]);
  assert.deepEqual(await getPeers("AAPL", false), []);
  assert.equal(await getInsiders("AAPL", false), null);
  assert.equal(await findAlternatives("AAPL", false), null);
});

test("company size keeps its own currency and moves up a unit when rounding does", () => {
  assert.equal(companySize(3_460_000, "USD"), "US$3.46 trillion");
  assert.equal(companySize(999.9, "GBP"), "£1 billion");
  assert.match(companySize(50_000, "EUR"), /^€50 billion$/);
  assert.equal(companySize(50_000, "?"), "50 billion");
});

test("a profit multiple beside a sales multiple is explained", () => {
  const a = { ...emptyFundamentals("AAA"), pe: 20 };
  const b = { ...emptyFundamentals("BBB"), priceToSales: 4 };
  const value = compareStocks(a, b).measures.find((m: Measure) => m.key === "value")!;
  assert.equal(value.winner, "unknown");
  assert.match(value.note ?? "", /can't be compared/);
});

test("a single known figure is enough to count as live", () => {
  const only = (metric: Record<string, number>) => mapFundamentals("AAA", { metrics: { metric } }).source;
  assert.equal(only({ dividendYieldIndicatedAnnual: 2 }), "live");
  assert.equal(only({}), "unavailable");
});
