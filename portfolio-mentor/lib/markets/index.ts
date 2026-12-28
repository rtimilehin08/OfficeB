import type { MarketsSnapshot, Trend } from "../contracts.ts";
import { fetchJson, mapLimit } from "../sources/http.ts";
import { changeOver, priceHistory } from "../sources/yahoo.ts";
import { INDEXES, SECTOR_FUNDS } from "./info.ts";
import { estimateFearGreed, parseCnn, sortByMonth } from "./mood.ts";
import { sampleMarkets } from "./sample.ts";

const CNN = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata";
// CNN turns away callers that don't look like a browser.
const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function toTrend(symbol: string, name: string, price: number, closes: number[]): Trend {
  return {
    symbol,
    name,
    price,
    day: changeOver(closes, 1),
    week: changeOver(closes, 5),
    month: changeOver(closes, 21),
    points: closes.slice(-63), // about three months
  };
}

async function cnnFearGreed(): Promise<MarketsSnapshot["fearGreed"]> {
  try {
    const data = await fetchJson<unknown>(CNN, {
      sourceName: "CNN",
      revalidate: 1800,
      headers: { "User-Agent": BROWSER, Accept: "application/json" },
    });
    return parseCnn(data);
  } catch {
    return null;
  }
}

export async function getMarkets(sample: boolean): Promise<MarketsSnapshot> {
  if (sample) return sampleMarkets();

  const wanted = [...INDEXES, ...SECTOR_FUNDS];
  const [cnn, histories] = await Promise.all([
    cnnFearGreed(),
    // The estimate below needs a longer S&P 500 history than the charts do.
    mapLimit(wanted, 8, (w) => priceHistory(w.symbol, w.symbol === "^GSPC" ? "1y" : "3mo")),
  ]);

  const closes = new Map<string, number[]>();
  const trends = wanted.map((w, i) => {
    const h = histories[i];
    if (!h) return null;
    closes.set(w.symbol, h.closes);
    return toTrend(w.symbol, w.name, h.price, h.closes);
  });
  const got = (from: number, to?: number) => trends.slice(from, to).filter((t): t is Trend => t !== null);
  const indexes = got(0, INDEXES.length);
  const sectors = sortByMonth(got(INDEXES.length));
  const fearGreed = cnn ?? estimateFearGreed(closes.get("^VIX") ?? [], closes.get("^GSPC") ?? []);

  const notes: string[] = [];
  if (indexes.length + sectors.length === 0) {
    notes.push("Yahoo Finance did not answer, so market prices are missing. Try again in a few minutes.");
  } else {
    const missing = wanted.filter((_, i) => !trends[i]).map((w) => w.name);
    if (missing.length > 0) notes.push(`Yahoo Finance had no prices just now for: ${missing.join(", ")}.`);
  }
  if (!fearGreed) notes.push("The Fear and Greed score is not available right now.");
  else if (fearGreed.from === "estimate") {
    notes.push("CNN's Fear and Greed score did not load, so the score below is our own simple estimate.");
  }

  const live = fearGreed !== null || indexes.length > 0 || sectors.length > 0;
  return { source: live ? "live" : "unavailable", fearGreed, indexes, sectors, notes };
}
