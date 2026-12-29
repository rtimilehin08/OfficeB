import type { Fundamentals, StockPick, Trend } from "../contracts.ts";
import type { StockRef } from "../stocks.ts";

export interface Sector {
  /** Sector fund whose price shows how the sector is doing. */
  etf: string;
  name: string;
  companies: string[];
  /** Finnhub's own industry names that belong here. */
  industries: RegExp;
}

export const PICK_SECTORS: Sector[] = [
  { etf: "XLK", name: "Technology", companies: ["AAPL", "AVGO", "AMD", "ORCL", "INTC"], industries: /technology|semiconductor|software|electronic|communications? equip/i },
  { etf: "XLC", name: "Media and communications", companies: ["GOOGL", "META", "NFLX", "DIS", "TMUS"], industries: /media|communication(?!s? equip)|entertainment/i },
  { etf: "XLV", name: "Healthcare", companies: ["JNJ", "LLY", "UNH", "ABBV", "MRK"], industries: /health|pharma|biotech|life science/i },
  { etf: "XLF", name: "Banks and finance", companies: ["JPM", "V", "MA", "BAC", "GS"], industries: /bank|financ|insurance/i },
  { etf: "XLP", name: "Everyday essentials", companies: ["PG", "KO", "COST", "WMT", "PEP"], industries: /consumer products|beverage|food|tobacco|household/i },
  { etf: "XLY", name: "Shopping and leisure", companies: ["AMZN", "HD", "MCD", "F", "GM"], industries: /retail|auto|hotel|leisure|textile|apparel|consumer/i },
  { etf: "XLE", name: "Oil and gas", companies: ["XOM", "CVX", "COP", "SLB", "EOG"], industries: /energy|oil/i },
  { etf: "XLU", name: "Power and water", companies: ["NEE", "SO", "DUK", "CEG", "AEP"], industries: /utilit/i },
  { etf: "XLB", name: "Raw materials", companies: ["LIN", "SHW", "FCX", "NEM", "APD"], industries: /chemical|metal|mining|packaging|paper/i },
  { etf: "XLRE", name: "Property", companies: ["PLD", "AMT", "EQIX", "WELL", "O"], industries: /real estate|reit/i },
  { etf: "XLI", name: "Industry and transport", companies: ["CAT", "GE", "HON", "UNP", "DE"], industries: /aerospace|machinery|industrial|airline|logistic|transport|rail|building|construction|electrical|commercial|professional|trading|marine/i },
];

// Common holdings that are not in the lists above, so they need no lookup.
const KNOWN: Record<string, string> = {
  "US:NVDA": "XLK", "US:MSFT": "XLK", "US:TSLA": "XLY", "US:GOOG": "XLC",
  "UK:RR": "XLI", "UK:BA": "XLI", "UK:BP": "XLE", "UK:SHEL": "XLE", "UK:AZN": "XLV", "UK:GSK": "XLV",
  "UK:HSBA": "XLF", "UK:LLOY": "XLF", "UK:BARC": "XLF", "UK:NWG": "XLF", "UK:LGEN": "XLF", "UK:AV": "XLF",
  "UK:ULVR": "XLP", "UK:DGE": "XLP", "UK:TSCO": "XLP", "UK:BATS": "XLP", "UK:VOD": "XLC", "UK:NG": "XLU",
  "UK:RIO": "XLB", "UK:GLEN": "XLB",
};

/** Sector fund symbol for a holding, or null if we can't tell. */
export function sectorOf(ref: Pick<StockRef, "symbol" | "market">, industry?: string | null): string | null {
  const known = KNOWN[`${ref.market}:${ref.symbol}`];
  if (known) return known;
  if (ref.market === "US") {
    const listed = PICK_SECTORS.find((s) => s.companies.includes(ref.symbol));
    if (listed) return listed.etf;
  }
  return industry ? (PICK_SECTORS.find((s) => s.industries.test(industry))?.etf ?? null) : null;
}

/** Sectors the owner does not hold, strongest month first. Sectors without a trend keep their list order at the end. */
export function chooseSectors(held: ReadonlySet<string>, trends: Trend[]): Sector[] {
  const month = new Map(trends.map((t) => [t.symbol, t.month]));
  const rank = (s: Sector) => month.get(s.etf) ?? -Infinity;
  return PICK_SECTORS.filter((s) => !held.has(s.etf)).sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    return x === y ? 0 : y - x;
  });
}

/** A different group of the list each month, so the ideas do not repeat every time. */
export function rotate(companies: string[], count: number, now: Date): string[] {
  const start = now.getUTCFullYear() * 12 + now.getUTCMonth();
  return Array.from({ length: Math.min(count, companies.length) }, (_, i) => companies[(start + i) % companies.length]!);
}

interface Check {
  points: 0 | 1 | 2;
  text: string;
  /** The same number told as a risk, used when this is the weakest check. */
  risk: string;
}

const pct = (n: number) => `${n.toFixed(1)}%`;

/** Points for a number where higher is better. */
const high = (n: number, great: number, ok: number) => (n >= great ? 2 : n >= ok ? 1 : 0);

export interface Score {
  /** Out of 10. */
  score: number;
  checks: Check[];
}

/** Five checks worth 0 to 2 points each, scaled to 10. Null when fewer than three can be made. */
export function scoreStock(f: Fundamentals, isBank = false): Score | null {
  const checks: Check[] = [];
  if (f.pe !== null) {
    checks.push(
      f.pe <= 0
        ? { points: 0, text: "It is not making a profit right now.", risk: "It is not making a profit right now." }
        : {
            points: f.pe < 18 ? 2 : f.pe < 30 ? 1 : 0,
            text: `The price is ${f.pe.toFixed(1)} times its yearly profit (P/E), which is ${f.pe < 18 ? "fairly cheap" : f.pe < 30 ? "about middling" : "expensive"}.`,
            risk: `At ${f.pe.toFixed(1)} times its yearly profit (P/E) the shares are not cheap, so weak results could hit the price.`,
          },
    );
  }
  if (f.revenueGrowth !== null) {
    const g = f.revenueGrowth;
    checks.push({
      points: high(g, 10, 3),
      text: g < 0 ? `Sales shrank ${pct(-g)} over the last year.` : `Sales grew ${pct(g)} over the last year.`,
      risk: g < 0 ? `Sales shrank ${pct(-g)} over the last year.` : `Sales grew only ${pct(g)} over the last year, so the share price may rise slowly.`,
    });
  }
  if (f.netMargin !== null) {
    const m = f.netMargin;
    checks.push({
      points: high(m, 20, 8),
      text: m < 0 ? `It loses money: ${pct(-m)} of its sales.` : `It keeps ${pct(m)} of its sales as profit.`,
      risk: m < 0 ? `It loses money: ${pct(-m)} of its sales.` : `It keeps only ${pct(m)} of its sales as profit, so rising costs would hurt.`,
    });
  }
  // Banks borrow as part of their business, so this check says nothing useful about them.
  if (f.debtToEquity !== null && !isBank) {
    const d = f.debtToEquity;
    checks.push(
      d < 0
        ? { points: 0, text: "It owes more than everything it owns is worth.", risk: "It owes more than everything it owns is worth." }
        : {
            points: d < 0.5 ? 2 : d < 1.5 ? 1 : 0,
            text: `Its debt is ${d.toFixed(1)} times what shareholders own in it, which is ${d < 0.5 ? "low" : d < 1.5 ? "moderate" : "high"}.`,
            risk: `Its debt is ${d.toFixed(1)} times what shareholders own in it, which costs more when interest rates rise.`,
          },
    );
  }
  if (f.analysts) {
    const { buy, hold, sell } = f.analysts;
    const total = buy + hold + sell;
    if (total > 0) {
      checks.push({
        points: high(buy / total, 0.7, 0.5),
        text: `${buy} of ${total} analysts (bank and broker researchers) rate it a buy.`,
        risk: `Only ${buy} of ${total} analysts (bank and broker researchers) rate it a buy.`,
      });
    }
  }
  if (checks.length < 3) return null;
  const points = checks.reduce((s, c) => s + c.points, 0);
  return { score: Math.round((points / (checks.length * 2)) * 100) / 10, checks };
}

function riskOf(f: Fundamentals, weakest: Check): string {
  if (weakest.points < 2) return weakest.risk;
  if (f.price && f.week52High && f.price >= f.week52High * 0.9) {
    return "The price is within 10% of its highest point in a year, so you may be buying near a peak.";
  }
  return "Any single company can fall sharply on one bad result, however good its numbers look.";
}

export function toPick(f: Fundamentals, sector: Sector, scored: Score, month: number | null): StockPick {
  const good = [...scored.checks].sort((a, b) => b.points - a.points).filter((c) => c.points > 0);
  const weakest = [...scored.checks].sort((a, b) => a.points - b.points)[0]!;
  return {
    symbol: f.symbol,
    name: f.name,
    sector: sector.name,
    why: [
      `It scores ${scored.score} out of 10 on our ${scored.checks.length} checks.`,
      ...good.filter((c) => c !== weakest || c.points === 2).slice(0, 3).map((c) => c.text),
      ...(month === null
        ? []
        : [`Its sector, ${sector.name.toLowerCase()}, is ${month < 0 ? "down" : "up"} ${pct(Math.abs(month))} over one month.`]),
    ],
    risk: riskOf(f, weakest),
  };
}
