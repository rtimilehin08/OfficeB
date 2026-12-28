import { fetchJson } from "./http.ts";

// Finnhub free plan: US stocks, 60 calls a minute. Docs: https://finnhub.io/docs/api
const HOUR = 3600;

export function hasFinnhub(): boolean {
  return Boolean(process.env.FINNHUB_API_KEY?.trim());
}

function get<T>(path: string, params: Record<string, string>, revalidate: number): Promise<T> {
  const query = new URLSearchParams(params);
  return fetchJson<T>(`https://finnhub.io/api/v1${path}?${query}`, {
    sourceName: "Finnhub",
    revalidate,
    headers: { "X-Finnhub-Token": process.env.FINNHUB_API_KEY?.trim() ?? "" },
  });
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
