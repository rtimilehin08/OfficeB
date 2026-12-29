import { freshUrl } from "./sources/http.ts";
import type { AccountSummary, PortfolioSnapshot, Position } from "./types.ts";
import { samplePositions, sampleSummary } from "./sample-data.ts";

const BASE_URLS = {
  live: "https://live.trading212.com/api/v0",
  demo: "https://demo.trading212.com/api/v0",
} as const;

type Env = keyof typeof BASE_URLS;

const REQUEST_TIMEOUT_MS = 10_000;
const FAILURE_COOLDOWN_MS = 5_000;

export class Trading212Error extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

function config() {
  const key = process.env.T212_API_KEY?.trim();
  const secret = process.env.T212_API_SECRET?.trim();
  const env: Env = process.env.T212_ENV === "demo" ? "demo" : "live";
  return { key, secret, env };
}

/**
 * True when the app should show made-up sample data: USE_SAMPLE_DATA is "true",
 * or neither the key nor the secret is set yet. Setting only one of them is an error.
 */
export function usingSampleData(): boolean {
  const { key, secret } = config();
  if (process.env.USE_SAMPLE_DATA === "true") return true;
  if (!key && !secret) return true;
  if (!key || !secret) {
    throw new Trading212Error(
      "Only one of T212_API_KEY and T212_API_SECRET is set. Add both in your hosting settings.",
    );
  }
  return false;
}

async function get<T>(path: string): Promise<T> {
  const { key, secret, env } = config();
  const auth = Buffer.from(`${key}:${secret}`).toString("base64");
  const res = await fetch(freshUrl(`${BASE_URLS[env]}${path}`, 30), {
    headers: { Authorization: `Basic ${auth}` },
    // Trading 212 allows 1 summary call every 5 seconds. Cache for 30s.
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }).catch((err: unknown) => {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new Trading212Error("Trading 212 took too long to answer. Refresh in a minute.");
    }
    throw err;
  });
  if (!res.ok) {
    const hint =
      res.status === 401
        ? `Trading 212 rejected the API key (error 401 on ${path}). Check the key and secret match, come from your live ISA, and have no IP restriction.`
        : res.status === 403
          ? `Trading 212 refused access (error 403 on ${path}). The key is missing a permission: turn on the read permissions for account data and portfolio.`
        : res.status === 429
          ? "Too many requests to Trading 212. Wait a minute and refresh."
          : `Trading 212 returned an error (${res.status}).`;
    throw new Trading212Error(hint, res.status);
  }
  return (await res.json()) as T;
}

// Visitors who arrive while a fetch is running share it, so a cold cache
// never sends two summary calls inside Trading 212's 1-per-5-seconds limit.
let inFlight: Promise<PortfolioSnapshot> | null = null;

export function getPortfolio(): Promise<PortfolioSnapshot> {
  if (!inFlight) {
    const request = loadPortfolio();
    inFlight = request;
    request.then(
      () => {
        inFlight = null;
      },
      // After a failure (often a rate limit), reuse the error for 5 seconds
      // instead of calling Trading 212 again straight away.
      () => {
        setTimeout(() => {
          if (inFlight === request) inFlight = null;
        }, FAILURE_COOLDOWN_MS);
      },
    );
  }
  return inFlight;
}

async function loadPortfolio(): Promise<PortfolioSnapshot> {
  if (usingSampleData()) {
    return {
      summary: sampleSummary,
      positions: samplePositions,
      source: "sample",
      fetchedAt: new Date().toISOString(),
    };
  }
  const [summary, positions] = await Promise.all([
    get<AccountSummary>("/equity/account/summary"),
    get<Position[]>("/equity/positions"),
  ]);
  return {
    summary,
    positions,
    source: config().env,
    fetchedAt: new Date().toISOString(),
  };
}
