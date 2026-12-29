import type { AgentReport, EarningsCalendar, Fundamentals, MarketsSnapshot, NewsDigest, NewsItem, Suggestion } from "../contracts.ts";
import type { PortfolioContext } from "../context.ts";
import { formatMoney, formatPercent, formatSigned } from "../portfolio.ts";
import type { CalendarEvent } from "../calendar/parse.ts";
import { planLine, type Plan } from "./plan.ts";
import { marketStatus } from "./hours.ts";
import type { Mention } from "./mentions.ts";
import { MAX_CHARS } from "./messages.ts";
import { daysUntil, inDays, num, pairHoldings, weigh, type Held } from "./rules.ts";

export interface ChatFacts {
  ctx: PortfolioContext;
  report: AgentReport;
  news: NewsDigest;
  earnings: EarningsCalendar;
  markets: MarketsSnapshot;
  plan: Plan;
  bigDays: CalendarEvent[];
  mentions: (Mention & { fundamentals: Fundamentals | null })[];
  now: Date;
}
type Mentioned = ChatFacts["mentions"][number];

const CAN_ANSWER = `I can answer questions like these:
- How is my portfolio doing?
- What is my biggest risk?
- What should I look at today?
- Why do you suggest that for NVIDIA?
- Compare NVIDIA and Microsoft
- What is in the news?
- When are the next results?
- How should I split my monthly money?
- What big days are coming up?
- What does P/E mean?`;

const GLOSSARY: [RegExp, string][] = [
  [/\bp\/?e\b/i, "P/E is the share price divided by the profit the company makes per share in a year. A P/E of 20 means you pay 20 for each 1 of yearly profit. Lower is cheaper, but fast-growing companies usually have a higher one."],
  [/\b(p\/?s|price to sales)\b/i, "Price to sales is the company's total value divided by its yearly sales. Lower is cheaper. It helps when a company makes no profit yet."],
  [/market cap/i, "Market cap is what the whole company is worth: the share price times the number of shares."],
  [/dividend/i, "A dividend is cash a company pays its shareholders, usually from profits. The yield is a year of those payments as a percentage of the share price."],
  [/unreali[sz]ed/i, "Unrealised profit or loss is what you have gained or lost on paper. It becomes real only when you sell."],
  [/insider/i, "Insiders are a company's own directors and top managers. When they buy shares with their own money it can show confidence. They sell for many reasons, so sales tell you less."],
  [/bullish|bearish/i, "Bullish means expecting prices to rise. Bearish means expecting prices to fall."],
  [/\b(etf|fund)s?\b/i, "An ETF is a fund you buy like a share. It holds many companies at once, so one bad company hurts less."],
  [/\bisa\b/i, "A Stocks and Shares ISA is a UK account where your gains and dividends are free of UK tax."],
  [/dollar cost|pound cost|\bdca\b/i, "Dollar cost averaging means putting in the same amount of money on a regular date, such as every month. You buy more shares when prices are low and fewer when they are high, so you don't have to guess the best day."],
  [/\btrim/i, "To trim means to sell a small part of a holding and keep the rest."],
  [/\b(cpi|inflation)\b/i, "Inflation is how fast prices rise. CPI is the main way to measure it. High inflation can keep interest rates high, which often weighs on shares."],
  [/fear (and|&) greed/i, "The Fear and Greed score runs from 0 (investors are very scared) to 100 (investors are very greedy). It shows mood, not where prices go next."],
];

/** Answers common questions from the facts alone, for when there is no AI. */
export function rulesAnswer(question: string, f: ChatFacts): string {
  return pickAnswer(question.toLowerCase(), f).slice(0, MAX_CHARS);
}

function pickAnswer(q: string, f: ChatFacts): string {
  const m = f.mentions;
  if (/\b(place|execute)\b.*\b(trade|order)|\bmake (a|the|this|that|my) (trade|order)|\b(buy|sell)\b.*\bfor me\b/.test(q))
    return "I can't place trades. You make every trade yourself in the Trading 212 app. I can tell you what stands out in your holdings first, if you ask about one.";
  if (/\b(earnings|results|reports? (on|next|soon)|next report|reporting)\b|\bwhen\b.*\breports?\b/.test(q)) return earningsAnswer(f);
  if (/\b(news|headlines?|stories)\b/.test(q)) return newsAnswer(f);
  if (m.length >= 2) return compareAnswer(f);
  if (m.length === 1) return stockAnswer(m[0]!, f);
  if (/\b(what|meaning|means?|explain|define)\b/.test(q)) {
    const term = GLOSSARY.find(([re]) => re.test(q) && /\b(what(['’]?s| is| are| does)|mean|explain|define)/.test(q));
    if (term && !/\bmy\b/.test(q)) return term[1];
  }
  if (/\b(dca|averaging|split|rebalanc|target|per month|monthly|each month|every month)|\b(how much|what (percent|%)|percentages?)\b.*\b(hold|own|invest|put)/.test(q)) return planAnswer(f);
  if (/\b(big days?|calendar|economic|economy|events?|fed|interest rates?|inflation|jobs report)\b/.test(q)) return bigDaysAnswer(f);
  if (/\b(compare|versus|vs)\b/.test(q)) return "Name two stocks and I will compare them, for example: Compare NVIDIA and Microsoft. For a stock you don't own, its short code in capitals works best, such as AMD.";
  if (/\b(risk|risky|riskiest|worr(y|ied)|danger|concentrat|diversif)/.test(q)) return riskAnswer(f);
  if (/\b(markets?|mood|fear|greed|closed)\b|\bopen (now|today|yet)\b/.test(q)) return marketAnswer(f);
  if (/\b(suggest|suggestions?|should i|look at|action|buy|sell|trim|do today|to do)\b/.test(q)) return actionsAnswer(f);
  if (/\b(portfolio|doing|holdings?|isa|profit|loss|losing|performance|worth|cash|best|worst|invest(ed|ments?))\b/.test(q)) return portfolioAnswer(f);
  return CAN_ANSWER;
}

const ccy = (f: ChatFacts) => f.ctx.snapshot.summary.currency;
const heldFor = (m: Mention, f: ChatFacts): Held | undefined =>
  m.ref ? pairHoldings(f.ctx).find((h) => h.ref === m.ref) : undefined;
const newsFor = (symbol: string, f: ChatFacts) => f.news.company.filter((n) => n.symbol === symbol);
const newsLine = (n: NewsItem) => `- ${n.symbol ? `${n.symbol}: ` : ""}${n.title} (${n.tone}). ${n.reason}`.trim();
const nameOf = (m: Mentioned) => (m.ref ? m.name : m.fundamentals?.name || m.name);

function portfolioAnswer(f: ChatFacts): string {
  const { summary } = f.ctx.snapshot;
  const held = pairHoldings(f.ctx);
  if (held.length === 0) return `You have no holdings yet, and ${formatMoney(summary.cash.availableToTrade, ccy(f))} in cash.`;
  const inv = summary.investments;
  const percent = inv.totalCost > 0 ? (inv.unrealizedProfitLoss / inv.totalCost) * 100 : 0;
  const ranked = [...held].sort((a, b) => b.holding.pnlPercent - a.holding.pnlPercent);
  const line = ({ ref, holding }: Held) =>
    `${ref.name}, ${formatSigned(holding.pnl, ccy(f))} (${formatPercent(holding.pnlPercent)})`;
  const lines = [
    `Your account is worth ${formatMoney(summary.totalValue, ccy(f))}, including ${formatMoney(summary.cash.availableToTrade, ccy(f))} in cash.`,
    `On paper you are ${inv.unrealizedProfitLoss >= 0 ? "up" : "down"} ${formatMoney(Math.abs(inv.unrealizedProfitLoss), ccy(f))} (${formatPercent(percent)}) on what you hold.`,
  ];
  if (ranked.length > 1) lines.push(`Best so far: ${line(ranked[0]!)}.`, `Weakest so far: ${line(ranked.at(-1)!)}.`);
  const top = f.report.suggestions.find(needsLook);
  lines.push(top ? `First thing to look at: ${top.headline}` : "Nothing needs action right now.");
  return lines.join("\n");
}

function riskAnswer(f: ChatFacts): string {
  const held = pairHoldings(f.ctx);
  if (held.length === 0) return "You have no holdings yet, so there is no risk to report.";
  const stocks = held.filter((h) => h.ref.kind === "stock");
  const lines: string[] = [];
  const big = stocks[0];
  if (big) {
    const w = big.holding.weightPercent;
    lines.push(
      `Your biggest single-company risk is ${big.ref.name}, at ${num(w)}% of your invested money. If it fell 20%, your investments would drop by about ${num(w * 0.2)}%, or ${formatMoney(big.holding.value * 0.2, ccy(f))}.`,
      w > 25 ? "That is over 25%, which is a lot to have in one company." : "That is under the 25% level where we start to warn you.",
    );
  } else lines.push("You hold only funds, which spread your money across many companies. That lowers the risk from any one of them.");
  if (stocks.length >= 3) {
    const top = stocks.slice(0, 3);
    lines.push(`Your three biggest companies (${top.map((h) => h.ref.name).join(", ")}) make up ${num(top.reduce((s, h) => s + h.holding.weightPercent, 0))}% together.`);
  }
  const worst = [...held].sort((a, b) => a.holding.pnlPercent - b.holding.pnlPercent)[0]!;
  if (worst.holding.pnl < 0) lines.push(`Your weakest holding is ${worst.ref.name}, down ${num(Math.abs(worst.holding.pnlPercent))}% since you bought.`);
  const soon = f.earnings.upcoming.filter((e) => {
    const d = daysUntil(e.date, f.now);
    return d !== null && d >= 0 && d <= 7;
  });
  if (soon.length) lines.push(`Results are due within a week for ${soon.map((e) => e.name).join(", ")}, and prices often jump on the day.`);
  return lines.join("\n");
}

const needsLook = (s: Suggestion) => s.action !== "hold" || s.urgency !== "low";

function planAnswer(f: ChatFacts): string {
  if (f.plan.rows.length === 0) return "You have no holdings yet, so there is nothing to split.";
  return [
    `If you add ${formatMoney(f.plan.monthly, ccy(f))} a month, this split moves you towards a safer balance:`,
    ...f.plan.rows.slice(0, 12).map((r) => `- ${planLine(r, ccy(f))}`),
    "No single company gets a target above 15%. You can change the monthly amount on the Agent page.",
  ].join("\n");
}

function bigDaysAnswer(f: ChatFacts): string {
  if (f.bigDays.length === 0) return "I have no big days in the next two weeks. The Calendar page shows the months after that.";
  return ["Big days in the next two weeks:", ...f.bigDays.slice(0, 8).map((e) => `- ${e.date}${e.time ? ` ${e.time}` : ""}, ${e.place}: ${e.title}. ${e.effect}`)].join("\n");
}

function actionsAnswer(f: ChatFacts): string {
  const list = f.report.suggestions;
  if (list.length === 0) return "You have no holdings yet, so there is nothing to suggest.";
  const active = list.filter(needsLook).slice(0, 5);
  if (active.length === 0) return "Nothing needs action right now. All your holdings are marked Hold.";
  return ["Here is what stands out, most urgent first:", ...active.map((s) => `- ${s.symbol} (${s.action}): ${s.headline}`), "Ask me why about any of them. The choice is yours."].join("\n");
}

function stockAnswer(m: Mentioned, f: ChatFacts): string {
  const s = m.ref && f.report.suggestions.find((x) => x.symbol === m.symbol);
  const story = newsFor(m.symbol, f)[0];
  const latest = story ? [`Latest news: ${story.title} (${story.tone}).`] : [];
  if (s) return [`${s.name}: ${s.action}. ${s.headline}`, ...s.reasons.map((r) => `- ${r}`), ...latest].join("\n");

  const held = heldFor(m, f);
  const { signals } = weigh({
    symbol: m.symbol, name: m.name, fund: m.ref?.kind === "fund", holding: held?.holding ?? null,
    fundamentals: m.fundamentals, insiders: null, news: null, performance: null, nextEarnings: null, now: f.now,
  });
  if (!signals.length) return `I don't have figures for ${m.name}. ${NO_FIGURES}`;
  const part = (title: string, keep: (points: number) => boolean) => {
    const texts = signals.filter((x) => keep(x.points)).map((x) => `- ${x.text}`);
    return texts.length ? [title, ...texts] : [];
  };
  return [
    `${nameOf(m)}${m.ref ? "" : " is not in your holdings"}. Here is what the figures say.`,
    ...part("In its favour:", (p) => p > 0),
    ...part("Against it:", (p) => p < 0),
    ...part("Also worth knowing:", (p) => p === 0),
    ...latest,
    "This is a quick check of a few figures, not a full study.",
  ].join("\n");
}

const NO_FIGURES = "The free data covers US shares only and needs a Finnhub key. A US share's short code in capitals works best, such as AMD.";

const METRICS: [string, keyof Fundamentals, string, "low" | "high" | null][] = [
  ["P/E (price divided by yearly profit per share, lower is cheaper)", "pe", "", "low"],
  ["Sales growth in a year", "revenueGrowth", "%", "high"],
  ["Profit growth in a year", "epsGrowth", "%", "high"],
  ["Profit kept from each 100 of sales", "netMargin", "", "high"],
  ["Debt compared with what shareholders own (lower is safer)", "debtToEquity", "", "low"],
  ["Dividend (yearly cash paid to you)", "dividendYield", "%", null],
];

const twoPlaces = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 2 });

function compareAnswer(f: ChatFacts): string {
  const known = f.mentions.filter((m) => m.fundamentals);
  const unknown = f.mentions.filter((m) => !m.fundamentals).map(nameOf);
  const gap = unknown.length ? [`No figures for ${unknown.join(", ")}. ${NO_FIGURES}`] : [];
  const lines: string[] = [];
  const wins = new Map<string, number>();
  let scored = 0;
  if (known.length >= 2)
    for (const [label, key, unit, better] of METRICS) {
      const values = known.map((m) => m.fundamentals![key] as number | null);
      if (values.every((v) => v === null)) continue;
      lines.push(`- ${label}: ${known.map((m, i) => `${nameOf(m)} ${values[i] === null ? "not known" : twoPlaces(values[i]!) + unit}`).join(", ")}`);
      // A P/E or debt figure at or below zero means a loss or missing equity, not a bargain.
      const usable = values.every((v) => v !== null && (better !== "low" || v > 0 || (key === "debtToEquity" && v === 0)));
      if (!better || !usable) continue;
      const best = better === "low" ? Math.min(...(values as number[])) : Math.max(...(values as number[]));
      if (values.filter((v) => v === best).length !== 1) continue;
      scored++;
      const winner = nameOf(known[values.indexOf(best)]!);
      wins.set(winner, (wins.get(winner) ?? 0) + 1);
    }
  if (scored) {
    const tally = [...wins].sort((a, b) => b[1] - a[1]).map(([n, w]) => `${n} looks better on ${w}`);
    lines.push(`Of ${scored} measures we can judge, ${tally.join(" and ")}. That does not make either one a safe buy.`);
  }
  const owned = f.mentions.flatMap((m) => {
    const h = heldFor(m, f);
    return h ? [`${m.name} is ${num(h.holding.weightPercent)}% of your invested money, ${h.holding.pnl >= 0 ? "up" : "down"} ${num(Math.abs(h.holding.pnlPercent))}%.`] : [];
  });
  return [`${f.mentions.map(nameOf).join(" compared with ")}:`, ...lines, ...owned, ...gap].join("\n");
}

function newsAnswer(f: ChatFacts): string {
  const picked = f.mentions.length ? f.mentions.flatMap((m) => newsFor(m.symbol, f).slice(0, 4)) : f.news.company.slice(0, 5);
  if (picked.length)
    return ["The main stories from the past week (bullish means good for the price, bearish means bad):", ...picked.map(newsLine), ...(f.mentions.length ? [] : f.news.world.slice(0, 2).map(newsLine))].join("\n");
  if (f.news.source === "unavailable") return "The news did not load. Try again in a few minutes.";
  if (f.mentions.length) return `I found no news from the past week about ${f.mentions.map((m) => m.name).join(" or ")}. I only follow news for stocks you hold.`;
  return f.news.world.length ? ["No news about your holdings this week. In the wider world:", ...f.news.world.slice(0, 4).map(newsLine)].join("\n") : "I found no news about your holdings this week.";
}

function earningsAnswer(f: ChatFacts): string {
  const symbols = new Set(f.mentions.map((m) => m.symbol));
  const events = f.earnings.upcoming
    .filter((e) => (!symbols.size || symbols.has(e.symbol)) && (daysUntil(e.date, f.now) ?? -1) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);
  if (events.length)
    return [
      "Next results (when a company says how much it sold and earned):",
      ...events.map((e) => `- ${e.name}: ${e.date}, ${inDays(daysUntil(e.date, f.now)!)}${e.time ? `, ${e.time}` : ""}${e.epsEstimate !== null ? `. Expected profit per share: ${e.epsEstimate}` : ""}`),
      "Dates can move, so check the company's own site before you act.",
    ].join("\n");
  if (f.earnings.source === "unavailable") return "Results dates did not load. They need a free Finnhub key and cover US shares only.";
  return `I have no upcoming results date for ${symbols.size ? f.mentions.map((m) => m.name).join(" or ") : "your holdings"}. The free data covers US shares only.`;
}

function marketAnswer(f: ChatFacts): string {
  const fg = f.markets.fearGreed;
  const lines = marketStatus(f.now).map((m) => `${m.name}: ${m.text}.`);
  lines.push("Bank holidays are not tracked.");
  if (fg) lines.push(`Mood: ${Math.round(fg.score)} out of 100 (${fg.rating}), where 0 is very fearful and 100 is very greedy.${fg.from === "estimate" ? " This is our own estimate." : ""}`);
  for (const i of f.markets.indexes.slice(0, 3))
    if (i.month !== null) lines.push(`${i.name}: ${formatPercent(i.month)} over the past month.`);
  if (!fg && !f.markets.indexes.length) lines.push("Market mood did not load just now.");
  return lines.join("\n");
}
