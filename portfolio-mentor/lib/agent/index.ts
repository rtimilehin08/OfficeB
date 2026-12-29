import { getFundamentals, getInsiders } from "../compare/index.ts";
import type { PortfolioContext } from "../context.ts";
import type { AgentReport, EarningsCalendar, Fundamentals, NewsDigest } from "../contracts.ts";
import { getEarnings } from "../earnings/index.ts";
import { getNews } from "../news/index.ts";
import { hasFinnhub } from "../sources/finnhub.ts";
import { mapLimit } from "../sources/http.ts";
import { changeOver, priceHistory, type PriceHistory } from "../sources/yahoo.ts";
import type { StockRef } from "../stocks.ts";
import { samplePerformance } from "./sample.ts";
import { countTones, nextEarningsDate, pairHoldings, performance, sortSuggestions, suggest } from "./rules.ts";

const MAX_HOLDINGS = 20;

export async function getSuggestions(ctx: PortfolioContext): Promise<AgentReport> {
  const [news, earnings] = await Promise.all([getNews(ctx, 7), getEarnings(ctx)]);
  return buildReport(ctx, news, earnings);
}

/** For callers that already have the news and earnings, so they are not fetched twice. */
export async function buildReport(ctx: PortfolioContext, news: NewsDigest, earnings: EarningsCalendar): Promise<AgentReport> {
  const now = new Date();
  const held = pairHoldings(ctx);
  const checked = held.slice(0, MAX_HOLDINGS);
  let missing = 0;

  const facts = await mapLimit(checked, 4, async ({ ref }) => {
    const code = ctx.sample ? ref.symbol : ref.finnhub;
    const [company, insiders, history] = await Promise.all([
      code && (ctx.sample || hasFinnhub()) ? getFundamentals(code, ctx.sample).catch(() => null) : null,
      code && ref.kind === "stock" && (ctx.sample || hasFinnhub()) ? getInsiders(code, ctx.sample).catch(() => null) : null,
      ref.yahoo && !ctx.sample ? priceHistory(ref.yahoo, "1y").catch(() => null) : null,
    ]);
    const loaded = company?.source === "unavailable" ? null : company;
    const chart = loaded?.price || !history ? null : fromPriceChart(ref, history);
    const fundamentals = loaded && chart
      ? { ...loaded, price: chart.price, dayChangePercent: chart.dayChangePercent, week52High: loaded.week52High ?? chart.week52High, week52Low: loaded.week52Low ?? chart.week52Low }
      : (loaded ?? chart);
    if (!fundamentals || (company && !loaded && ref.kind === "stock")) missing++;
    const recent = ctx.sample
      ? (samplePerformance[ref.symbol] ?? null)
      : history && history.closes.length > 0 ? performance(history.price, history.closes) : null;
    return { fundamentals, insiders, recent };
  });

  const suggestions = checked.map(({ ref, holding }, i) =>
    suggest({
      symbol: ref.symbol,
      name: ref.name,
      fund: ref.kind === "fund",
      holding,
      fundamentals: facts[i]?.fundamentals ?? null,
      insiders: facts[i]?.insiders ?? null,
      news: news.source === "unavailable" ? null : countTones(news.company, ref),
      performance: facts[i]?.recent ?? null,
      nextEarnings: nextEarningsDate(earnings.upcoming, ref, now),
      now,
    }),
  );

  const notes: string[] = [];
  if (held.length > checked.length) notes.push(`Checked your ${MAX_HOLDINGS} largest holdings out of ${held.length}.`);
  if (!ctx.sample) {
    if (!hasFinnhub()) notes.push("Add a free FINNHUB_API_KEY in your hosting settings for company figures. Until then, suggestions stay cautious.");
    else if (checked.some(({ ref }) => ref.kind === "stock" && !ref.finnhub))
      notes.push("Free company figures cover US shares only, so suggestions for your other shares stay cautious.");
    if (missing > 0) notes.push(`Some prices or figures did not load for ${missing} of your holdings. Try again in a minute.`);
    if (news.source === "unavailable") notes.push("News did not load, so it is not counted in these suggestions.");
    if (earnings.source === "unavailable" && hasFinnhub()) notes.push("Results dates did not load, so check them before you act.");
  }
  return { source: ctx.sample ? "sample" : "live", suggestions: sortSuggestions(suggestions), notes };
}

/** Day move and one-year range from the price chart, for shares Finnhub does not cover. */
function fromPriceChart(ref: StockRef, { price, currency, closes }: PriceHistory): Fundamentals {
  const fullYear = closes.length >= 200;
  return {
    source: "live", symbol: ref.symbol, name: ref.name, sector: null, currency: currency ?? "",
    price, dayChangePercent: changeOver(closes, 1), marketCapMillions: null,
    pe: null, priceToSales: null, priceToBook: null, revenueGrowth: null, epsGrowth: null,
    netMargin: null, debtToEquity: null, dividendYield: null,
    week52High: fullYear ? Math.max(price, ...closes) : null,
    week52Low: fullYear ? Math.min(price, ...closes) : null,
    analysts: null,
  };
}
