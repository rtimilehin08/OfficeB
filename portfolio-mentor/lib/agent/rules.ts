import type { Action, EarningsEvent, Fundamentals, InsiderActivity, NewsItem, Suggestion } from "../contracts.ts";
import type { PortfolioContext } from "../context.ts";
import type { Holding } from "../portfolio.ts";
import { changeOver } from "../sources/yahoo.ts";
import type { StockRef } from "../stocks.ts";

// How a suggestion is made: each fact below adds or takes away points. Good signs add, warning
// signs take away. At BUY_AT or above we say "buy", at SELL_AT or below we say "sell".
// Checks that found nothing score 0, and too few checks means no buy or sell at all.
export const RULES = {
  BUY_AT: 3,
  SELL_AT: -3,
  /** Totals this far from zero are worth a look. */
  WATCH_AT: 2,
  /** Of 6 checks: valuation, one-year range, recent performance, insiders, analysts, news. */
  MIN_CHECKS: 3,
  /** Percent of the portfolio in one company. Above MAX costs 3 points, above LARGE costs 1 and rules out a buy. */
  MAX_WEIGHT: 25,
  LARGE_WEIGHT: 15,
  URGENT_WEIGHT: 40,
  BIG_GAIN: 100,
  BIG_LOSS: -20,
  /** A one-day move of this size, up or down, is urgent. */
  DAY_MOVE: 5,
  HIGH_PE: 40,
  LOW_PE: 15,
  /** P/E divided by yearly profit growth. */
  CHEAP_FOR_GROWTH: 1,
  DEAR_FOR_GROWTH: 2.5,
  /** Within this percent of the one-year high or low. */
  NEAR_HIGH: 5,
  NEAR_LOW: 10,
  /** Insiders sell for many ordinary reasons, so a few sales do not count. */
  MIN_INSIDER_SELLS: 5,
  MIN_ANALYSTS: 5,
  ANALYST_BUY_SHARE: 0.7,
  ANALYST_WEAK_SHARE: 0.35,
  MIN_NEWS: 3,
  NEWS_GAP: 2,
  EARNINGS_DAYS: 7,
  /** Three-month change that counts as strong or weak, in percent. */
  STRONG_QUARTER: 10,
  WEAK_QUARTER: -15,
  /** A fall from the one-year high that counts as a dip. Funds move less, so theirs is smaller. */
  DIP: 15,
  FUND_DIP: 10,
} as const;

/** How the price has moved lately, in percent. */
export interface Performance {
  month: number | null;
  quarter: number | null;
  /** Above or below its average price of the last 200 trading days. */
  versusAverage: number | null;
  belowHigh: number;
}

/** From a year of daily closes, oldest first. */
export function performance(price: number, closes: number[]): Performance {
  const high = Math.max(price, ...closes);
  const last200 = closes.slice(-200);
  const average = last200.reduce((s, c) => s + c, 0) / last200.length;
  return {
    month: changeOver(closes, 21),
    quarter: changeOver(closes, 63),
    versusAverage: last200.length === 200 ? (price / average - 1) * 100 : null,
    belowHigh: (1 - price / high) * 100,
  };
}

export interface RuleInput {
  symbol: string;
  name: string;
  fund: boolean;
  /** Null for a stock the owner does not hold. */
  holding: Holding | null;
  fundamentals: Fundamentals | null;
  insiders: InsiderActivity | null;
  news: { bullish: number; bearish: number; neutral: number } | null;
  performance: Performance | null;
  /** YYYY-MM-DD */
  nextEarnings: string | null;
  now: Date;
}

export interface Signal {
  points: number;
  text: string;
}

export interface Weighed {
  signals: Signal[];
  score: number;
  checks: number;
}

export const num = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 1 });
const pct = (n: number) => `${num(Math.abs(n))}%`;
const upDown = (n: number) => (n >= 0 ? "up" : "down");

/** Whole days from today (London) to a YYYY-MM-DD date. Null if the date is not valid. */
export function daysUntil(date: string | null, now: Date): number | null {
  if (!date) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return Number.isFinite(days) ? days : null;
}

export function inDays(days: number): string {
  return days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

/** Lists every fact with its points. Used for holdings and, in the chat, for stocks not owned. */
export function weigh(i: RuleInput): Weighed {
  const signals: Signal[] = [];
  const add = (points: number, text: string) => signals.push({ points, text });
  let checks = 0;
  const { holding: h, fundamentals: f } = i;

  if (h) {
    const share = `It is ${pct(h.weightPercent)} of your invested money`;
    if (i.fund) add(0, `${share}. It is a fund, so that money is spread across many companies.`);
    else if (h.weightPercent > RULES.MAX_WEIGHT)
      add(-3, `${share}. Over ${RULES.MAX_WEIGHT}% in one company is risky, because one bad day there hurts a lot.`);
    else if (h.weightPercent > RULES.LARGE_WEIGHT) add(-1, `${share}, already a large share for one company.`);
    else add(0, `${share}.`);

    const result = `You are ${upDown(h.pnl)} ${pct(h.pnlPercent)} on it since you bought`;
    if (h.pnlPercent >= RULES.BIG_GAIN) add(i.fund ? 0 : -1, `${result}. Some people sell part of a gain this big to lock it in.`);
    else if (h.pnlPercent <= RULES.BIG_LOSS) add(i.fund ? 0 : -1, `${result}. Check that your reason for buying it still holds.`);
    else add(0, `${result}.`);
  }

  const day = f?.dayChangePercent;
  if (day != null && Math.abs(day) >= RULES.DAY_MOVE)
    add(0, `The price went ${upDown(day)} ${pct(day)} in the latest trading day, which is a big move.`);

  if (f && !i.fund && f.pe !== null) {
    checks++;
    const pe = `Its P/E (share price divided by yearly profit per share) is ${num(f.pe)}`;
    if (f.pe <= 0) add(-1, `${pe}, which means it is losing money.`);
    else {
      if (f.pe > RULES.HIGH_PE) add(-1, `${pe}. Above ${RULES.HIGH_PE} is expensive.`);
      else if (f.pe <= RULES.LOW_PE) add(1, `${pe}. ${RULES.LOW_PE} or less is fairly cheap.`);
      else add(0, `${pe}, a middling level.`);
      if (f.epsGrowth !== null) {
        const ratio = f.epsGrowth > 0 ? f.pe / f.epsGrowth : null;
        const growth = `Yearly profit per share ${f.epsGrowth >= 0 ? "grew" : "fell"} ${pct(f.epsGrowth)}`;
        if (ratio === null) add(-1, f.epsGrowth < 0 ? `${growth}.` : "Yearly profit per share grew 0%, so it is not growing.");
        else if (ratio <= RULES.CHEAP_FOR_GROWTH) add(1, `${growth}, which is fast compared with its P/E of ${num(f.pe)}.`);
        else if (ratio >= RULES.DEAR_FOR_GROWTH) add(-1, `${growth}, which is slow for a P/E of ${num(f.pe)}.`);
      }
    }
  }

  // Our source leaves P/E empty when a company makes a loss, so look at the margin instead.
  if (f && !i.fund && f.pe === null && f.netMargin !== null && f.netMargin < 0) {
    checks++;
    add(-1, `It is losing money: about ${num(-f.netMargin)} for every 100 of sales.`);
  }

  if (f?.price && f.week52High && f.week52Low) {
    checks++;
    const below = ((f.week52High - f.price) / f.week52High) * 100;
    const above = ((f.price - f.week52Low) / f.week52Low) * 100;
    const nearHigh = below <= RULES.NEAR_HIGH;
    const nearLow = above <= RULES.NEAR_LOW;
    if (nearHigh && !nearLow)
      add(i.fund ? 0 : -1, below > 0
        ? `The price is only ${pct(below)} below its highest of the past year, so a lot of good news may already be in it.`
        : "The price is 0% below its highest of the past year, so a lot of good news may already be in it.");
    else if (nearLow && !nearHigh)
      add(i.fund ? 0 : 1, `The price is only ${pct(Math.max(above, 0))} above its lowest of the past year. That can be a bargain, or a sign of trouble.`);
  }

  const p = i.performance;
  if (p && p.quarter !== null) {
    checks++;
    const recent = `Over the last three months the price is ${upDown(p.quarter)} ${pct(p.quarter)}${p.month === null ? "" : `, and over the last month ${upDown(p.month)} ${pct(p.month)}`}`;
    const above = p.versusAverage !== null && p.versusAverage > 0;
    const below = p.versusAverage !== null && p.versusAverage < 0;
    if (p.quarter >= RULES.STRONG_QUARTER && above) add(i.fund ? 0 : 1, `${recent}. It has been rising steadily.`);
    else if (p.quarter <= RULES.WEAK_QUARTER && below) add(i.fund ? 0 : -1, `${recent}. It has been falling for a while.`);
    else add(0, `${recent}.`);
    if (isDip(p, i.fund))
      add(1, i.fund
        ? `It is ${pct(p.belowHigh)} below its highest price of the past year. For a fund spread across many companies, a dip like this can be a chance to buy cheaper.`
        : `It is ${pct(p.belowHigh)} below its highest price of the past year, but still above its 200-day average. That can be a chance to buy cheaper.`);
  }

  if (i.insiders && !i.fund) {
    checks++;
    const { buys, sells, netShares } = i.insiders;
    const counts = `In the last 90 days company insiders (its own bosses) made ${buys} ${buys === 1 ? "buy" : "buys"} and ${sells} ${sells === 1 ? "sale" : "sales"}`;
    if (buys > 0 && netShares > 0) add(1, `${counts}, and bought more shares than they sold.`);
    else if (sells >= RULES.MIN_INSIDER_SELLS && netShares < 0)
      add(-1, `${counts}, and sold more shares than they bought. Insiders also sell for ordinary reasons, such as tax.`);
  }

  const a = f?.analysts;
  const total = a ? a.buy + a.hold + a.sell : 0;
  if (a && !i.fund && total >= RULES.MIN_ANALYSTS) {
    checks++;
    const view = `Of ${total} analysts (people paid to study shares), ${a.buy} say buy, ${a.hold} hold and ${a.sell} sell`;
    if (a.buy / total >= RULES.ANALYST_BUY_SHARE) add(1, `${view}.`);
    else if (a.buy / total < RULES.ANALYST_WEAK_SHARE) add(-1, `${view}, which is a weak score.`);
  }

  const n = i.news;
  if (n && !i.fund && n.bullish + n.bearish + n.neutral >= RULES.MIN_NEWS) {
    checks++;
    const gap = n.bullish - n.bearish;
    const text = `This week we found ${n.bullish} bullish (good) and ${n.bearish} bearish (bad) news ${n.bearish === 1 ? "story" : "stories"} about it.`;
    if (gap >= RULES.NEWS_GAP) add(1, text);
    else if (gap <= -RULES.NEWS_GAP) add(-1, text);
    else if (n.bullish && n.bearish) add(0, text);
  }

  return { signals, score: signals.reduce((s, x) => s + x.points, 0), checks };
}

/** A single share must still be above its long-run average, so a share that only keeps falling is not called a chance. */
function isDip(p: Performance, fund: boolean): boolean {
  if (p.quarter === null) return false; // too new to judge
  return fund ? p.belowHigh >= RULES.FUND_DIP : p.belowHigh >= RULES.DIP && (p.versusAverage ?? -1) > 0;
}

export function suggest(i: RuleInput): Suggestion {
  const { signals, score, checks } = weigh(i);
  const { name, holding, fund } = i;
  const weight = holding?.weightPercent ?? 0;
  const day = i.fundamentals?.dayChangePercent ?? 0;
  const bigMove = Math.abs(day) >= RULES.DAY_MOVE;
  const wait = daysUntil(i.nextEarnings, i.now);
  const soon = !fund && wait !== null && wait >= 0 && wait <= RULES.EARNINGS_DAYS;
  const tooHeavy = !fund && weight > RULES.MAX_WEIGHT;
  const bigLoss = (holding?.pnlPercent ?? 0) <= RULES.BIG_LOSS;
  const large = !fund && weight > RULES.LARGE_WEIGHT;
  const dip = i.performance !== null && isDip(i.performance, fund);
  const thin = !fund && checks < RULES.MIN_CHECKS;

  let action: Action = "hold";
  let look = false;
  if (fund) action = dip ? "buy" : "hold";
  else if (!thin) {
    if (score >= RULES.BUY_AT && !large) action = "buy";
    else if (score <= RULES.SELL_AT) action = "sell";
    else look = Math.abs(score) >= RULES.WATCH_AT;
  }
  if (soon || (bigMove && action !== "sell")) {
    action = "hold";
    look = true;
  } else if (action === "hold" && (bigLoss || tooHeavy)) look = true;

  const urgency =
    bigMove || (!fund && weight > RULES.URGENT_WEIGHT) ? "high" : action !== "hold" || look ? "normal" : "low";

  const reasons = signals.map((s) => s.text);
  if (soon) reasons.unshift(`It reports results ${inDays(wait!)} (${i.nextEarnings}). Prices often jump either way on the day.`);
  if (thin) reasons.push(`Only ${checks} of our 6 checks had enough data, so this is not a firm view.`);

  const good = signals.filter((s) => s.points > 0).length;
  const bad = signals.filter((s) => s.points < 0).length;
  const tally = `${bad} warning ${bad === 1 ? "sign" : "signs"} and ${good} good ${good === 1 ? "sign" : "signs"}`;
  let headline: string;
  if (soon) headline = `${name} reports results ${inDays(wait!)}. Better to wait for them before acting.`;
  else if (bigMove && action === "hold")
    headline = `${name} went ${upDown(day)} ${pct(day)} in the latest trading day. Find out why before you act.`;
  else if (action === "sell")
    headline = tooHeavy
      ? `${name} is ${pct(weight)} of your invested money. Consider selling a little to spread the risk.`
      : `${name} shows ${tally}. Consider selling a little.`;
  else if (fund && action === "buy") headline = `${name} is ${pct(i.performance!.belowHigh)} below its high. If you add money regularly, this is a cheaper time to do it.`;
  else if (action === "buy") headline = `${name} shows ${tally}. It may be worth adding a little.`;
  else if (tooHeavy) headline = `${name} is a big ${pct(weight)} of your invested money. Think twice before adding more.`;
  else if (bigLoss) headline = `You are down ${pct(holding!.pnlPercent)} on ${name}. Check that your reason for buying still holds.`;
  else if (thin) headline = `Not enough data on ${name} for a firm view, so hold for now.`;
  else if (look)
    headline = score > 0
      ? large
        ? `${name} shows ${tally}, but it is already ${pct(weight)} of your money, so don't add more.`
        : `${name} shows ${tally}. That is positive, but not enough to buy more yet.`
      : `${name} shows ${tally}. Keep an eye on it.`;
  else if (fund) headline = `${name} is a fund spread across many companies. No action needed.`;
  else headline = good && bad ? `Good and bad signs on ${name} roughly balance. No action needed.` : `Nothing stands out on ${name}. No action needed.`;

  return { symbol: i.symbol, name, action, urgency, headline, reasons };
}

const URGENCY = { high: 0, normal: 1, low: 2 };
const ACTION: Record<Action, number> = { sell: 0, buy: 1, hold: 2 };

/** Most urgent first. Ties keep their order, which is largest holding first. */
export function sortSuggestions(list: Suggestion[]): Suggestion[] {
  return [...list].sort((a, b) => URGENCY[a.urgency] - URGENCY[b.urgency] || ACTION[a.action] - ACTION[b.action]);
}

export interface Held {
  ref: StockRef;
  holding: Holding;
}

/** Joins each holding to its stock reference. Holdings are sorted by value and refs are not. */
export function pairHoldings(ctx: Pick<PortfolioContext, "snapshot" | "holdings" | "refs">): Held[] {
  return ctx.snapshot.positions
    .map((p, i) => ({ ref: ctx.refs[i]!, value: p.walletImpact.currentValue }))
    .sort((a, b) => b.value - a.value)
    .map(({ ref }, i) => ({ ref, holding: ctx.holdings[i]! }));
}

const isFor = (symbol: string | null, ref: StockRef) =>
  symbol !== null && (symbol === ref.symbol || symbol === ref.finnhub);

export function countTones(items: NewsItem[], ref: StockRef) {
  const counts = { bullish: 0, bearish: 0, neutral: 0 };
  for (const n of items) if (isFor(n.symbol, ref)) counts[n.tone]++;
  return counts;
}

export function nextEarningsDate(events: EarningsEvent[], ref: StockRef, now: Date): string | null {
  const dates = events.filter((e) => isFor(e.symbol, ref) && (daysUntil(e.date, now) ?? -1) >= 0).map((e) => e.date);
  return dates.sort()[0] ?? null;
}
