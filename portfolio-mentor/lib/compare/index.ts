import type { Fundamentals, InsiderActivity } from "../contracts.ts";
import { finnhub, hasFinnhub } from "../sources/finnhub.ts";
import { mapLimit } from "../sources/http.ts";
import { emptyFundamentals, mapFundamentals, mapInsiders, mapPeers } from "./map.ts";
import { sampleFundamentals, sampleInsiders, samplePeers } from "./sample.ts";
import { pickAlternatives, type Alternative } from "./verdict.ts";

export { SAMPLE_SYMBOLS } from "./sample.ts";
export type { Alternative } from "./verdict.ts";

const orNull = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/**
 * Company numbers for one stock. Never throws: what could not be loaded is null.
 * pe is null for a loss-making company. debtToEquity is a ratio (1.5 means debt is 1.5 times equity).
 * Live mode needs a US symbol (StockRef.finnhub, not StockRef.symbol).
 */
export async function getFundamentals(symbol: string, sample: boolean): Promise<Fundamentals> {
  if (sample) return sampleFundamentals(symbol) ?? emptyFundamentals(symbol);
  if (!hasFinnhub()) return emptyFundamentals(symbol);
  const [quote, profile, metrics, recommendations] = await Promise.all([
    orNull(finnhub.quote(symbol)),
    orNull(finnhub.profile(symbol)),
    orNull(finnhub.metrics(symbol)),
    orNull(finnhub.recommendations(symbol)),
  ]);
  return mapFundamentals(symbol, { quote, profile, metrics, recommendations });
}

/** Similar companies, closest first as listed by Finnhub. Empty when unknown. */
export async function getPeers(symbol: string, sample: boolean): Promise<string[]> {
  if (sample) return samplePeers(symbol);
  if (!hasFinnhub()) return [];
  return mapPeers(symbol, await orNull(finnhub.peers(symbol)));
}

/** Insider trades over the last 90 days. Null when unknown, which is not the same as no trades. */
export async function getInsiders(symbol: string, sample: boolean): Promise<InsiderActivity | null> {
  if (sample) return sampleInsiders(symbol);
  if (!hasFinnhub()) return null;
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const now = Date.now();
  const from = day(now - 90 * 86_400_000);
  return mapInsiders(symbol, await orNull(finnhub.insiders(symbol, from, day(now))), from);
}

/** Up to 3 cheaper rivals. An empty list means none passed. Null means the figures could not be loaded. */
export async function findAlternatives(symbol: string, sample: boolean): Promise<Alternative[] | null> {
  const [base, peers] = await Promise.all([forValuation(symbol, sample), getPeers(symbol, sample)]);
  const rivals = (await mapLimit(peers.slice(0, 6), 4, (p) => forValuation(p, sample)))
    .filter((f): f is Fundamentals => f !== null && f.source !== "unavailable");
  if (base.pe === null && base.priceToSales === null) return null;
  return rivals.length === 0 ? null : pickAlternatives(base, rivals);
}

/** Skips the price and analyst calls to stay well inside 60 calls a minute. */
async function forValuation(symbol: string, sample: boolean): Promise<Fundamentals> {
  if (sample || !hasFinnhub()) return getFundamentals(symbol, sample);
  const [profile, metrics] = await Promise.all([orNull(finnhub.profile(symbol)), orNull(finnhub.metrics(symbol))]);
  return mapFundamentals(symbol, { profile, metrics });
}
