import type { Fundamentals, InsiderActivity } from "../contracts.ts";
import type {
  FinnhubInsider, FinnhubMetrics, FinnhubProfile, FinnhubQuote, FinnhubRecommendation,
} from "../sources/finnhub.ts";

export const TICKER = /^[A-Z0-9.-]{1,10}$/;

/** Tidies a typed ticker. Null when it can't be one. */
export function parseTicker(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim().toUpperCase();
  return TICKER.test(t) ? t : null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const positive = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

export function emptyFundamentals(symbol: string): Fundamentals {
  return {
    source: "unavailable", symbol, name: symbol, sector: null, currency: "USD",
    price: null, dayChangePercent: null, marketCapMillions: null,
    pe: null, priceToSales: null, priceToBook: null,
    revenueGrowth: null, epsGrowth: null, netMargin: null, debtToEquity: null, dividendYield: null,
    week52High: null, week52Low: null, analysts: null,
  };
}

export interface RawFundamentals {
  quote?: FinnhubQuote | null;
  profile?: FinnhubProfile | null;
  metrics?: FinnhubMetrics | null;
  recommendations?: FinnhubRecommendation[] | null;
}

/** Any part may be missing. Finnhub answers an unknown ticker with zeros and empty objects, not an error. */
export function mapFundamentals(symbol: string, raw: RawFundamentals): Fundamentals {
  const { quote, profile } = raw;
  const m = raw.metrics?.metric ?? {};
  const first = (pick: (v: unknown) => number | null, ...keys: string[]) => {
    for (const k of keys) {
      const n = pick(m[k]);
      if (n !== null) return n;
    }
    return null;
  };
  const price = positive(quote?.c);
  const f: Fundamentals = {
    ...emptyFundamentals(symbol),
    name: text(profile?.name) ?? symbol,
    sector: text(profile?.finnhubIndustry),
    price,
    dayChangePercent: price === null ? null : num(quote?.dp),
    // The profile currency is the one used in company filings, so a foreign one can't be shown as dollars.
    marketCapMillions: !profile?.currency || profile.currency === "USD" ? positive(profile?.marketCapitalization) : null,
    // A negative ratio means a loss (or negative book value), not a cheap share.
    pe: first(positive, "peTTM", "peBasicExclExtraTTM"),
    priceToSales: first(positive, "psTTM", "psAnnual"),
    priceToBook: first(positive, "pbQuarterly", "pbAnnual"),
    revenueGrowth: first(num, "revenueGrowthTTMYoy"),
    epsGrowth: first(num, "epsGrowthTTMYoy"),
    netMargin: first(num, "netProfitMarginTTM", "netProfitMarginAnnual"),
    debtToEquity: first(num, "totalDebt/totalEquityQuarterly", "totalDebt/totalEquityAnnual"),
    dividendYield: first(num, "dividendYieldIndicatedAnnual", "currentDividendYieldTTM"),
    week52High: first(positive, "52WeekHigh"),
    week52Low: first(positive, "52WeekLow"),
    analysts: mapAnalysts(raw.recommendations),
  };
  // Anything beyond the empty record counts, so one lone figure still reaches the page.
  const empty = emptyFundamentals(symbol);
  const found = (Object.keys(f) as (keyof Fundamentals)[]).some((k) => f[k] !== empty[k]);
  return { ...f, source: found ? "live" : "unavailable" };
}

function mapAnalysts(rows: FinnhubRecommendation[] | null | undefined): Fundamentals["analysts"] {
  if (!Array.isArray(rows)) return null;
  const latest = rows
    .filter((r) => r && typeof r.period === "string")
    .sort((x, y) => y.period.localeCompare(x.period))[0];
  if (!latest) return null;
  const n = (v: unknown) => positive(v) ?? 0;
  const out = {
    buy: n(latest.strongBuy) + n(latest.buy),
    hold: n(latest.hold),
    sell: n(latest.sell) + n(latest.strongSell),
  };
  return out.buy + out.hold + out.sell > 0 ? out : null;
}

export function mapPeers(symbol: string, rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  const clean = rows.map(parseTicker).filter((t): t is string => t !== null && t !== symbol);
  return [...new Set(clean)].slice(0, 10);
}

/** Counts only open-market trades: P is a buy, S is a sale. Grants, gifts and tax withholding say little. */
export function mapInsiders(symbol: string, raw: FinnhubInsider | null, from: string): InsiderActivity | null {
  if (!Array.isArray(raw?.data)) return null;
  const out: InsiderActivity = { symbol, buys: 0, sells: 0, netShares: 0, latest: null };
  for (const t of raw.data) {
    const code = t?.transactionCode;
    const date = t?.transactionDate;
    if ((code !== "P" && code !== "S") || typeof date !== "string" || date < from) continue;
    const shares = Math.abs(num(t.change) ?? 0);
    if (code === "P") out.buys++;
    else out.sells++;
    out.netShares += code === "P" ? shares : -shares;
    if (!out.latest || date > out.latest) out.latest = date;
  }
  return out;
}
