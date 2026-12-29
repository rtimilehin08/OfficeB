import type {
  AgentReport, EarningsCalendar, EarningsEvent, MarketsSnapshot, NewsDigest, NewsItem, Suggestion,
} from "../contracts.ts";
import type { Email } from "../email.ts";
import { formatMoney, formatPercent, formatSigned } from "../portfolio.ts";
import { renderEmail, type Block, type Item, type Tone } from "./blocks.ts";
import type { Breakdown, Slice } from "./breakdown.ts";
import { bigMoves, type Move } from "./moves.ts";
import type { Picks } from "./picks.ts";

const STORIES_PER_TONE = 2;
const WORLD_STORIES = 5;

export interface Common {
  sample: boolean;
  now: Date;
}

const tone = (n: number): Tone => (n > 0 ? "up" : n < 0 ? "down" : "plain");

function longDate(d: Date): string {
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" });
}

/** YYYY-MM-DD in London, a number of days from now. */
export function londonDay(now: Date, plusDays = 0): string {
  const today = now.toLocaleDateString("sv-SE", { timeZone: "Europe/London" });
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + plusDays);
  return d.toISOString().slice(0, 10);
}

export function earningsWithin(events: EarningsEvent[], now: Date, days: number): EarningsEvent[] {
  const [from, to] = [londonDay(now), londonDay(now, days)];
  return events.filter((x) => x.date >= from && x.date <= to).sort((a, b) => a.date.localeCompare(b.date));
}

function finish(c: Common, subject: string, title: string, blocks: Block[]): Email {
  return renderEmail(c.sample ? `[SAMPLE] ${subject}` : subject, title, [
    ...(c.sample ? [{ type: "notice" as const, text: "These are made-up sample numbers, not your account." }] : []),
    ...blocks,
  ]);
}

function notesBlocks(notes: string[]): Block[] {
  const unique = [...new Set(notes)];
  return unique.length
    ? [{ type: "heading", text: "Good to know" }, { type: "list", items: unique.map((text) => ({ text })) }]
    : [];
}

function totalsBlock(b: Breakdown): Block {
  const c = b.currency;
  return {
    type: "rows",
    rows: [
      { left: "Total value", right: formatMoney(b.total, c), sub: "Your investments plus cash" },
      {
        left: b.pnl < 0 ? "Loss so far" : "Profit so far",
        right: `${formatSigned(b.pnl, c)} (${formatPercent(b.pnlPercent)})`,
        sub: "Unrealised: it only becomes final when you sell",
        tone: tone(b.pnl),
      },
    ],
  };
}

function suggestionItems(list: Suggestion[]): Item[] {
  return list.map((s) => ({
    label: `${s.symbol}: ${s.action}${s.urgency === "high" ? " (urgent)" : ""}`,
    text: s.headline,
    sub: s.reasons.join(" "),
  }));
}

const urgent = (agent: AgentReport) => agent.suggestions.filter((s) => s.urgency === "high");

function urgentBlocks(list: Suggestion[]): Block[] {
  return list.length ? [{ type: "heading", text: "Needs your attention" }, { type: "list", items: suggestionItems(list) }] : [];
}

function earningsBlocks(events: EarningsEvent[], title: string): Block[] {
  if (!events.length) return [];
  return [
    { type: "heading", text: title },
    { type: "text", text: "Companies report sales and profit on these days, and prices often jump or fall." },
    {
      type: "rows",
      rows: events.map((x) => ({
        left: `${x.symbol} (${x.name})`,
        right: longDate(new Date(`${x.date}T12:00:00Z`)),
        sub: x.time ? `${x.time === "before open" ? "Before" : "After"} the US market ${x.time === "before open" ? "opens" : "closes"}` : undefined,
      })),
    },
  ];
}

const storyNote = (n: NewsItem) =>
  [n.reason, n.knockOn && `Knock-on: ${n.knockOn}`, `(${n.publisher})`].filter(Boolean).join(" ");

function storyItems(items: NewsItem[], want: "bullish" | "bearish"): Item[] {
  return items
    .filter((n) => n.tone === want)
    .slice(0, STORIES_PER_TONE)
    .map((n) => ({
      label: want === "bullish" ? "▲ Good news (bullish)" : "▼ Bad news (bearish)",
      tone: want === "bullish" ? "up" : "down",
      text: n.title,
      sub: storyNote(n),
      url: n.url,
    }));
}

export interface MorningData extends Common {
  portfolio: Breakdown;
  news: NewsDigest;
  agent: AgentReport;
  earnings: EarningsCalendar;
}

export function buildMorning(d: MorningData): Email {
  const { portfolio: p, news } = d;
  const blocks: Block[] = [totalsBlock(p), ...urgentBlocks(urgent(d.agent))];
  const quiet: string[] = [];
  for (const row of p.rows) {
    const mine = news.company.filter((n) => n.symbol === row.symbol);
    const items = [...storyItems(mine, "bullish"), ...storyItems(mine, "bearish")];
    if (items.length) blocks.push({ type: "heading", text: `${row.symbol} (${row.name})` }, { type: "list", items });
    else quiet.push(row.symbol);
  }
  if (quiet.length && news.source !== "unavailable") {
    blocks.push({ type: "text", text: `No clearly good or bad news today for: ${quiet.join(", ")}.` });
  }
  if (news.world.length) {
    blocks.push(
      { type: "heading", text: "World news in simple words" },
      {
        type: "list",
        items: news.world.slice(0, WORLD_STORIES).map((n) => ({
          text: n.title,
          sub: storyNote(n),
          url: n.url,
        })),
      },
    );
  }
  blocks.push(
    ...earningsBlocks(earningsWithin(d.earnings.upcoming, d.now, 7), "Company results in the next 7 days"),
    ...notesBlocks([...news.notes, ...d.agent.notes, ...d.earnings.notes]),
  );
  return finish(
    d,
    `Morning digest: ${formatMoney(p.total, p.currency)}, ${p.pnl < 0 ? "loss" : "profit"} ${formatMoney(Math.abs(p.pnl), p.currency)}`,
    `Good morning. ${longDate(d.now)}`,
    blocks,
  );
}

export interface AfternoonData extends Common {
  moves: Move[];
  agent: AgentReport;
  notes: string[];
}

/**
 * Null when nothing is urgent, so a quiet day sends nothing.
 * The app has no memory of past emails. An urgent suggestion that lasts for weeks, such as too much
 * money in one company, would send the same alert every day, so without a big move today it waits for Monday.
 */
export function buildAfternoon(d: AfternoonData): Email | null {
  const moves = bigMoves(d.moves);
  const isMonday = new Date(londonDay(d.now)).getUTCDay() === 1;
  const calm = new Set(d.moves.map((m) => m.symbol));
  for (const m of moves) calm.delete(m.symbol);
  const alerts = urgent(d.agent).filter((s) => isMonday || !calm.has(s.symbol));
  if (!moves.length && !alerts.length) return null;
  const blocks: Block[] = [];
  if (moves.length) {
    blocks.push(
      { type: "heading", text: "Big moves today" },
      {
        type: "rows",
        rows: moves.map((m) => ({
          left: m.symbol,
          sub: m.name,
          right: `${m.percent > 0 ? "Up" : "Down"} ${Math.abs(m.percent).toFixed(1)}%`,
          tone: tone(m.percent),
        })),
      },
      { type: "text", text: "A big move is a reason to look at the news, not a reason to act straight away." },
    );
  }
  blocks.push(...urgentBlocks(alerts), ...notesBlocks([...d.notes, ...d.agent.notes]));
  const names = [...new Set([...moves.map((m) => m.symbol), ...alerts.map((s) => s.symbol)])];
  return finish(d, `Alert: ${names.slice(0, 4).join(", ")}${names.length > 4 ? " and more" : ""}`, "Something needs a look", blocks);
}

export interface MonthlyData extends Common {
  portfolio: Breakdown;
  markets: MarketsSnapshot;
  agent: AgentReport;
  earnings: EarningsCalendar;
  picks: Picks;
}

function slices(list: Slice[], currency: string): Block {
  return {
    type: "rows",
    rows: list.map((s) => ({ left: s.label, right: `${s.percent.toFixed(1)}%`, sub: formatMoney(s.value, currency) })),
  };
}

export function buildMonthly(d: MonthlyData): Email {
  const { portfolio: p, picks } = d;
  const c = p.currency;
  const month = d.now.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" });
  const totals = totalsBlock(p);
  if (totals.type === "rows") {
    totals.rows.push({ left: "Cash ready to invest", right: formatMoney(p.cash, c) });
    if (p.cashSetAside > 0) {
      totals.rows.push({ left: "Cash set aside", right: formatMoney(p.cashSetAside, c), sub: "In pies or waiting on orders" });
    }
  }
  const blocks: Block[] = [totals];
  if (p.rows.length) {
    blocks.push(
      { type: "heading", text: "Your holdings" },
      {
        type: "rows",
        rows: p.rows.map((r) => ({
          left: `${r.symbol} (${r.name})`,
          right: formatMoney(r.value, c),
          sub: `${r.pnl < 0 ? "Loss" : "Profit"} ${formatSigned(r.pnl, c)} (${formatPercent(r.pnlPercent)}) · ${r.weightPercent.toFixed(1)}% of your investments`,
        })),
      },
    );
  }
  if (p.best && p.worst) {
    blocks.push(
      { type: "heading", text: "Best and worst since you bought" },
      {
        type: "rows",
        rows: [
          { left: `Best: ${p.best.symbol}`, right: formatPercent(p.best.pnlPercent), tone: tone(p.best.pnlPercent) },
          { left: `Worst: ${p.worst.symbol}`, right: formatPercent(p.worst.pnlPercent), tone: tone(p.worst.pnlPercent) },
        ],
      },
    );
  }
  if (p.rows.length) {
    blocks.push(
      { type: "heading", text: "Where your holdings are listed" },
      slices(p.byMarket, c),
      { type: "heading", text: "Funds and single companies" },
      { type: "text", text: "A fund holds many companies at once, so one bad company hurts it less." },
      slices(p.byKind, c),
    );
  }
  const sectors = d.markets.sectors.filter((s) => s.month !== null);
  if (sectors.length) {
    blocks.push(
      { type: "heading", text: "US sectors over the last month" },
      { type: "text", text: "A sector is a group of similar companies. Strongest first." },
      { type: "rows", rows: sectors.map((s) => ({ left: s.name, right: formatPercent(s.month!), tone: tone(s.month!) })) },
    );
  }
  if (d.agent.suggestions.length) {
    blocks.push({ type: "heading", text: "Suggestions from your agent" }, { type: "list", items: suggestionItems(d.agent.suggestions) });
  }
  blocks.push(...earningsBlocks(earningsWithin(d.earnings.upcoming, d.now, 31), "Company results in the next month"));
  if (picks.picks.length) {
    blocks.push(
      { type: "heading", text: "New stock ideas" },
      { type: "text", text: "Ideas to research, from sectors where you own no single company. They are not instructions to buy." },
      {
        type: "list",
        items: picks.picks.map((x) => ({
          label: `${x.symbol} · ${x.sector}`,
          text: x.name,
          sub: `${x.why.join(" ")} Risk: ${x.risk}`,
        })),
      },
    );
  }
  blocks.push(...notesBlocks([...d.markets.notes, ...d.agent.notes, ...d.earnings.notes, ...picks.notes]));
  return finish(d, `Monthly report, ${month}: ${formatMoney(p.total, c)}`, `Your monthly report, ${month}`, blocks);
}
