import { fetchJson, SourceError } from "./http.ts";

// Yahoo's public chart feed. No key needed, but it is unofficial and can refuse calls,
// so callers must cope with it failing.
interface ChartResponse {
  chart?: {
    result?: {
      meta?: { regularMarketPrice?: number; currency?: string };
      timestamp?: number[];
      indicators?: { quote?: { close?: (number | null)[] }[] };
    }[] | null;
  };
}

export interface PriceHistory {
  price: number;
  currency: string | null;
  /** Daily closes, oldest first. */
  closes: number[];
}

export async function priceHistory(symbol: string, range: "5d" | "1mo" | "3mo" | "1y" = "3mo"): Promise<PriceHistory> {
  const data = await fetchJson<ChartResponse>(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`,
    { sourceName: "Yahoo Finance", revalidate: 900, headers: { "User-Agent": "Mozilla/5.0" } },
  );
  return parseChart(data);
}

export function parseChart(data: ChartResponse): PriceHistory {
  const r = data.chart?.result?.[0];
  const closes = (r?.indicators?.quote?.[0]?.close ?? []).filter((c): c is number => typeof c === "number");
  const price = r?.meta?.regularMarketPrice ?? closes.at(-1);
  if (price === undefined || closes.length === 0) throw new SourceError("Yahoo Finance");
  return { price, currency: r?.meta?.currency ?? null, closes };
}

/** Percent change over the last n trading days. Null when the history is too short. */
export function changeOver(closes: number[], days: number): number | null {
  const last = closes.at(-1);
  const then = closes.at(-1 - days);
  return last === undefined || !then ? null : ((last - then) / then) * 100;
}
