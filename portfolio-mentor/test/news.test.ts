import { test } from "node:test";
import assert from "node:assert/strict";
import { toStockRef } from "../lib/stocks.ts";
import { decodeEntities, googleNewsUrl, parseRss, type RssItem } from "../lib/news/rss.ts";
import { clean, collect, fromFinnhub, pickCompany, pickWorld, sameStory, searchName, type Story } from "../lib/news/collect.ts";
import { classifyCompany, classifyWorld } from "../lib/news/tone.ts";
import { readTags, tagRequest } from "../lib/news/ai-tags.ts";
import { sampleNews } from "../lib/news/sample.ts";
import { companyKnockOn, moneyAtStake, moneyBySymbol, sectionFor, touched } from "../lib/news/impact.ts";
import type { Holding } from "../lib/portfolio.ts";
import { parseRange } from "../lib/news/view.ts";
import { freshUrl } from "../lib/sources/http.ts";

const NOW = Date.parse("2026-03-10T12:00:00Z");
const nvda = toStockRef("NVDA_US_EQ", "NVIDIA");
const vusa = toStockRef("VUSAl_EQ", "Vanguard S&P 500 UCITS ETF");
const rr = toStockRef("RRl_EQ", "Rolls-Royce Holdings plc");
const item = (title: string, hoursAgo = 1, url = "https://a.com/x"): RssItem => ({
  title, url, publisher: "P", publishedAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
});

const FEED = `<?xml version="1.0"?><rss><channel><title>Search</title>
<item><title>Rolls-Royce &amp; partners win &#39;big&#x27; order - The Times</title><link>https://news.google.com/rss/articles/1?oc=5&amp;x=1</link>
<guid isPermaLink="false">1</guid><pubDate>Tue, 10 Mar 2026 10:00:00 GMT</pubDate><description>&lt;a&gt;</description><source url="https://thetimes.com">The Times</source></item>
<item><title><![CDATA[Shares <up> & away]]></title><link>https://a.com/2</link><pubDate>Tue, 10 Mar 2026 09:00:00 GMT</pubDate></item>
<item><title>No date</title><link>https://a.com/3</link></item>
<item><title>Cut off`;

test("RSS: entities, CDATA, publisher suffix and broken items", () => {
  const items = parseRss(FEED);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], {
    title: "Rolls-Royce & partners win 'big' order", url: "https://news.google.com/rss/articles/1?oc=5&x=1",
    publisher: "The Times", publishedAt: "2026-03-10T10:00:00.000Z",
  });
  assert.equal(items[1]!.title, "Shares <up> & away");
  assert.deepEqual(parseRss("<html>blocked</html>"), []);
  assert.equal(decodeEntities("&amp;lt; &bogus; &#99999999;"), "&lt; &bogus; &#99999999;");
});

test("searches use the index for funds and a short company name", () => {
  assert.equal(searchName(vusa), "S&P 500");
  assert.equal(searchName(rr), "Rolls-Royce");
  assert.equal(new URL(googleNewsUrl("S&P 500", 7)).searchParams.get("q"), "S&P 500 when:7d");
});

test("old, future, unsafe and repeated stories are dropped", () => {
  const out = clean([
    item("Nvidia unveils new chip for data centres today"),
    item("Nvidia unveils new chip for data centres"),
    item("Old", 25), item("Future", -5), item("Script", 1, "javascript:alert(1)"),
  ], 1, NOW);
  assert.deepEqual(out.map((i) => i.title), ["Nvidia unveils new chip for data centres today"]);
  assert.equal(sameStory("Nvidia shares rise 3%", "Nvidia shares fall 3%"), false);
});

test("company picks are newest first, capped, and prefer headlines naming the holding", () => {
  const many = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"].map((w, i) => item(`Nvidia ${w} ${w}s ${i}`, 10 - i));
  const out = pickCompany([item("Markets wobble", 0.5), ...many], nvda, 1, NOW);
  assert.equal(out.length, 5);
  assert.equal(out[0]!.title, "Nvidia foxtrot foxtrots 5");
  assert.equal(pickCompany([item("Markets wobble")], nvda, 1, NOW).length, 1);
});

test("world picks share space between topics", () => {
  const list = (w: string) => Array.from({ length: 9 }, (_, i) => item(`${w}${i} ${w}story${i}`));
  const out = pickWorld([{ theme: "rates", items: list("a") }, { theme: "tariffs", items: list("b") }], 1, NOW);
  assert.equal(out.filter((s) => s.theme === "rates").length, 4);
  assert.equal(out.length, 8);
});

test("Finnhub news is checked field by field", () => {
  assert.equal(fromFinnhub({ error: "x" }).length, 0);
  const out = fromFinnhub([null, { headline: "Hi", url: "https://a.com", datetime: 1773136800, source: "" }, { headline: "No date", url: "u" }]);
  assert.deepEqual(out.map((o) => o.publisher), ["Finnhub"]);
});

test("keyword labels for company headlines", () => {
  const cases: [string, string][] = [
    ["Tesla stock falls after recall", "bearish"],
    ["Nvidia beats estimates", "bullish"],
    ["Tesla misses delivery target", "bearish"],
    ["Acme cuts full-year profit forecast", "bearish"],
    ["Broker downgrades Microsoft", "bearish"],
    ["Upgrade for Rolls-Royce at UBS", "bullish"],
    ["Bank raises Nvidia price target", "bullish"],
    ["Acme losses narrow", "bullish"],
    ["Acme sales fall short", "bearish"],
    ["Nvidia beats estimates but shares fall", "neutral"],
    ["Beatson joins Waterfalls board", "neutral"],
    ["Acme cuts costs", "neutral"],
  ];
  for (const [title, tone] of cases) assert.equal(classifyCompany(title).tone, tone, title);
  assert.match(classifyCompany("Nvidia beats estimates").reason, /"beats"/);
});

test("world headlines are explained and linked to holdings", () => {
  const refs = [vusa, nvda, rr];
  const world = (t: string) => classifyWorld(t, "rates", refs);
  assert.equal(world("Fed cuts interest rates").tone, "bullish");
  assert.match(world("Fed cuts interest rates").reason, /US-listed shares: NVDA\./);
  assert.match(world("Bank of England raises rates").reason, /UK-listed shares: RR\./);
  assert.equal(world("UK inflation falls to 2%").tone, "bullish");
  assert.equal(world("Inflation jumps again").tone, "bearish");
  assert.equal(world("Hopes of rate cut fade").tone, "neutral");
  assert.equal(world("Trump imposes new steel tariffs").tone, "bearish");
  assert.match(world("Oil prices surge").reason, /fuel.*VUSA, NVDA, RR/);
  assert.doesNotMatch(classifyWorld("Oil prices surge", "conflict", []).reason, /your/);
});

test("AI labels are matched by id and validated", () => {
  const stories = ["a", "b", "c"].map((id): Story => ({ ...item(id), id, symbol: "NVDA", theme: null }));
  assert.equal(JSON.parse(tagRequest(stories, [nvda])).stories[1].id, "2");
  const tags = readTags(JSON.stringify({ tags: [
    { id: 1, tone: "bullish", reason: " Good — very ", knockOn: " Funds rise " }, { id: "1", tone: "bearish", reason: "repeat" },
    { id: "2", tone: "amazing", reason: "x" }, { id: "3", tone: "neutral", reason: 5 },
    { id: "9", tone: "neutral", reason: "x" }, { id: "__proto__", tone: "neutral", reason: "x" }, null,
  ] }), stories);
  assert.deepEqual(tags, { a: { tone: "bullish", reason: "Good, very", knockOn: "Funds rise" } });
  assert.deepEqual(readTags("sorry", stories), {});
});

test("one failed holding does not lose the rest, and Finnhub falls back to Google", async (t) => {
  process.env.FINNHUB_API_KEY = "k";
  t.after(() => { delete process.env.FINNHUB_API_KEY; });
  const seen: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const u = new URL(url);
    seen.push(u.host);
    if (u.host === "finnhub.io") return new Response("", { status: 500 });
    const q = u.searchParams.get("q")!;
    if (q.startsWith("S&P")) return new Response("<html>consent</html>");
    return new Response(FEED);
  });
  const out = await collect([nvda, vusa, rr], 1, NOW);
  assert.deepEqual(out.failed, ["VUSA"]);
  assert.equal(seen.filter((h) => h === "finnhub.io").length, 1);
  assert.ok(out.company.some((s) => s.symbol === "NVDA") && out.company.some((s) => s.symbol === "RR"));
  assert.equal(out.worldFailed, 0);
  assert.equal(out.world.length, 2);
});

test("sample news fits the chosen range", () => {
  const day = sampleNews(1, NOW);
  const week = sampleNews(7, NOW);
  assert.ok(day.company.length < week.company.length && day.world.length < week.world.length);
  assert.deepEqual([...new Set(week.company.map((i) => i.symbol))].sort(), ["MSFT", "NVDA", "RR", "TSLA", "VUSA"]);
  assert.ok(week.company.every((i) => i.tone === "neutral" || i.knockOn));
});

test("page address is parsed safely", () => {
  assert.equal(parseRange({ range: "week" }), "week");
  assert.equal(parseRange({ range: ["week"] }), "today");
});

test("a tone section puts the biggest holding first, two stories each, world last", () => {
  const news = (id: string, symbol: string | null, tone: "bullish" | "bearish" = "bullish") =>
    ({ ...item(id), id, symbol, tone, reason: "", knockOn: null });
  const items = [news("w", null), news("r1", "RR"), news("n1", "NVDA"), news("n2", "NVDA"), news("n3", "NVDA"), news("b", "RR", "bearish")];
  const weights = new Map([["NVDA", 30], ["RR", 10]]);
  const { shown, more } = sectionFor(items, "bullish", weights);
  assert.deepEqual(shown.map((i) => i.id), ["n1", "n2", "r1", "w"]);
  assert.deepEqual(more.map((i) => i.id), ["n3"]);
  assert.deepEqual(touched(items, "bullish", weights), { symbols: ["NVDA", "RR"], percent: 40 });
});

test("the effect on the owner's money and other holdings is spelled out", () => {
  const h = { symbol: "NVDA", value: 1000, weightPercent: 20 } as Holding;
  assert.match(moneyAtStake(h, "GBP"), /20\.0% of your money.*£50\.00/);
  const sap = toStockRef("SAPd_EQ", "SAP");
  assert.deepEqual([...moneyBySymbol([{ ref: sap, holding: h }, { ref: sap, holding: h }])], [["SAP", { value: 2000, weightPercent: 40 }]]);
  assert.match(companyKnockOn(nvda, [nvda, vusa], "bullish")!, /VUSA/);
  assert.equal(companyKnockOn(nvda, [nvda, vusa], "neutral"), null);
});

test("each cache period gets its own address", () => {
  assert.equal(freshUrl("https://a.com", 60, 59_000), "https://a.com#0");
  assert.equal(freshUrl("https://a.com", 60, 60_000), "https://a.com#1");
});

test("a company name matches whole words only", () => {
  const sage = toStockRef("SGEl_EQ", "Sage Group plc");
  const now = Date.now();
  const item = (title: string): RssItem => ({ title, url: `https://a.com/${title.length}`, publisher: "x", publishedAt: new Date(now - 60_000).toISOString() });
  const picked = pickCompany([item("A message for investors"), item("Sage's profit rises")], sage, 1, now);
  assert.deepEqual(picked.map((s) => s.title), ["Sage's profit rises"]);
});
