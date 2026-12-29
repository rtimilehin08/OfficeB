import { fetchJson, SourceError } from "./http.ts";

// Finnhub free plan: US stocks, 60 calls a minute. Docs: https://finnhub.io/docs/api
const HOUR = 3600;

export function hasFinnhub(): boolean {
  return Boolean(process.env.FINNHUB_API_KEY?.trim());
}

const RETRY_WAIT_MS = 20_000;
const MAX_TRIES = 4;
const REUSE_MS = 60_000;

// Several features ask for the same numbers in one visit. Sharing the answer for a minute
// saves calls, including in scheduled jobs, which skip the Next.js cache.
const recent = new Map<string, Promise<unknown>>();

function get<T>(path: string, params: Record<string, string>, revalidate: number): Promise<T> {
  const url = `https://finnhub.io/api/v1${path}?${new URLSearchParams(params)}`;
  const known = recent.get(url);
  if (known) return known as Promise<T>;
  const request = load<T>(url, revalidate);
  recent.set(url, request);
  request.then(
    () => setTimeout(() => recent.delete(url), REUSE_MS).unref(),
    () => recent.delete(url),
  );
  return request;
}

/** Status 429 means the free 60 calls a minute are used up, so wait for the next minute instead of leaving a gap. */
export async function withRateLimitRetry<T>(call: () => Promise<T>, waitMs = RETRY_WAIT_MS): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (err) {
      if (!(err instanceof SourceError) || err.status !== 429 || attempt === MAX_TRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
}

function load<T>(url: string, revalidate: number): Promise<T> {
  return withRateLimitRetry(() =>
    fetchJson<T>(url, {
      sourceName: "Finnhub",
      revalidate,
      headers: { "X-Finnhub-Token": process.env.FINNHUB_API_KEY?.trim() ?? "" },
    }),
  );
}

export interface FinnhubNews {
  id: number;
  headline: string;
  summary: string;
  source: string;
  url: string;
  /** Unix seconds */
  datetime: number;
}
export interface FinnhubQuote { c: number; dp: number | null; pc: number; h: number; l: number }
export interface FinnhubProfile {
  name?: string; currency?: string; finnhubIndustry?: string; marketCapitalization?: number;
}
export interface FinnhubMetrics { metric?: Record<string, number | string | null> }
export interface FinnhubRecommendation {
  period: string; strongBuy: number; buy: number; hold: number; sell: number; strongSell: number;
}
export interface FinnhubInsider {
  data?: { name: string; change: number; share: number; transactionDate: string; transactionCode: string; transactionPrice: number }[];
}
export interface FinnhubEarnings {
  earningsCalendar?: {
    symbol: string; date: string; hour: string;
    epsEstimate: number | null; epsActual: number | null;
    revenueEstimate: number | null; revenueActual: number | null;
  }[];
}

/** from and to are YYYY-MM-DD */
export const finnhub = {
  news: (symbol: string, from: string, to: string) =>
    get<FinnhubNews[]>("/company-news", { symbol, from, to }, HOUR),
  quote: (symbol: string) => get<FinnhubQuote>("/quote", { symbol }, 300),
  profile: (symbol: string) => get<FinnhubProfile>("/stock/profile2", { symbol }, 24 * HOUR),
  metrics: (symbol: string) => get<FinnhubMetrics>("/stock/metric", { symbol, metric: "all" }, 12 * HOUR),
  peers: (symbol: string) => get<string[]>("/stock/peers", { symbol }, 24 * HOUR),
  recommendations: (symbol: string) =>
    get<FinnhubRecommendation[]>("/stock/recommendation", { symbol }, 24 * HOUR),
  insiders: (symbol: string, from: string, to: string) =>
    get<FinnhubInsider>("/stock/insider-transactions", { symbol, from, to }, 12 * HOUR),
  earnings: (symbol: string, from: string, to: string) =>
    get<FinnhubEarnings>("/calendar/earnings", { symbol, from, to }, 12 * HOUR),
};
