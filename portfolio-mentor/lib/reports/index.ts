import type { PortfolioContext } from "../context.ts";
import type { AgentReport, EarningsCalendar, MarketsSnapshot, NewsDigest } from "../contracts.ts";
import type { Email } from "../email.ts";
import { buildReport } from "../agent/index.ts";
import { getFundamentals } from "../compare/index.ts";
import { getEarnings } from "../earnings/index.ts";
import { getMarkets } from "../markets/index.ts";
import { getNews } from "../news/index.ts";
import { finnhub, hasFinnhub } from "../sources/finnhub.ts";
import { fetchJson, mapLimit } from "../sources/http.ts";
import type { StockRef } from "../stocks.ts";
import { breakdown } from "./breakdown.ts";
import { buildAfternoon, buildMonthly, buildMorning } from "./emails.ts";
import type { ReportKind } from "./kinds.ts";
import { moveFromChart, moveFromQuote, type DayChart, type Move } from "./moves.ts";
import { getPicks } from "./picks.ts";

/** One slow feature must not stop the email: the scheduled job has 300 seconds in all. */
async function part<T>(work: Promise<T>, fallback: T, seconds = 90): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), seconds * 1000);
  });
  try {
    return await Promise.race([work, late]);
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

const missing = (what: string) => [`${what} could not be loaded this time.`];
const noNews = (): NewsDigest => ({
  source: "unavailable", days: 1, taggedBy: "keywords", company: [], world: [], notes: missing("News"),
});
const noAgent = (): AgentReport => ({ source: "unavailable", suggestions: [], notes: missing("Suggestions") });
const noEarnings = (): EarningsCalendar => ({
  source: "unavailable", upcoming: [], recent: [], notes: missing("Results dates"),
});
const noMarkets = (): MarketsSnapshot => ({
  source: "unavailable", fearGreed: null, indexes: [], sectors: [], notes: missing("Market trends"),
});

async function moveOf(ref: StockRef, sample: boolean, now: Date): Promise<number | null> {
  if (sample) return (await getFundamentals(ref.symbol, true)).dayChangePercent;
  if (ref.finnhub && hasFinnhub()) {
    const quote = await finnhub.quote(ref.finnhub).catch(() => null);
    if (quote) return moveFromQuote(quote, now);
  }
  if (!ref.yahoo) throw new Error("No price source");
  const chart = await fetchJson<DayChart>(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ref.yahoo)}?range=5d&interval=1d`,
    { sourceName: "Yahoo Finance", revalidate: 300, headers: { "User-Agent": "Mozilla/5.0" } },
  );
  return moveFromChart(chart, now);
}

async function getMoves(ctx: PortfolioContext, now: Date): Promise<{ moves: Move[]; notes: string[] }> {
  const failed: string[] = [];
  const moves: Move[] = [];
  await mapLimit(ctx.refs, 4, async (ref) => {
    try {
      const percent = await moveOf(ref, ctx.sample, now);
      moves.push({ symbol: ref.symbol, name: ref.name, percent });
    } catch {
      failed.push(ref.symbol);
    }
  });
  return { moves, notes: failed.length ? [`Today's price move could not be checked for ${failed.join(", ")}.`] : [] };
}

/** Same as the Agent page, but shares the results dates this email already loaded. */
function suggestions(ctx: PortfolioContext, dates: Promise<EarningsCalendar>): Promise<AgentReport> {
  const work = async () => buildReport(ctx, await part(getNews(ctx, 7), noNews(), 110), await dates);
  return part(work(), noAgent(), 180);
}

export type Prepared = { email: Email } | { email: null; reason: string };

/** Loads everything an email needs and builds it. Email is null only when there is nothing urgent to say. */
export async function prepareEmail(kind: ReportKind, ctx: PortfolioContext, now = new Date()): Promise<Prepared> {
  const common = { sample: ctx.sample, now };
  if (kind === "morning") {
    const dates = part(getEarnings(ctx), noEarnings());
    const [news, agent, earnings] = await Promise.all([
      part(getNews(ctx, 1), noNews(), 110),
      suggestions(ctx, dates),
      dates,
    ]);
    return { email: buildMorning({ ...common, portfolio: breakdown(ctx), news, agent, earnings }) };
  }
  if (kind === "afternoon") {
    const [{ moves, notes }, agent] = await Promise.all([
      part(getMoves(ctx, now), { moves: [], notes: missing("Today's price moves") }),
      suggestions(ctx, part(getEarnings(ctx), noEarnings())),
    ]);
    const email = buildAfternoon({ ...common, moves, notes, agent });
    if (email) return { email };
    return { email: null, reason: ["Nothing urgent today, so there is no alert to send.", ...notes].join(" ") };
  }
  // Ideas go first: Finnhub's free plan allows 60 calls a minute, and suggestions cope better with gaps.
  const trends = part(getMarkets(ctx.sample), noMarkets(), 15);
  const picks = await part(getPicks(ctx, now, trends), { picks: [], notes: missing("Stock ideas") }, 80);
  const dates = part(getEarnings(ctx), noEarnings(), 90);
  const [markets, agent, earnings] = await Promise.all([trends, suggestions(ctx, dates), dates]);
  return { email: buildMonthly({ ...common, portfolio: breakdown(ctx), markets, agent, earnings, picks }) };
}
