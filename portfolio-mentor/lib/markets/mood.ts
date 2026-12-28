import type { MarketsSnapshot, Trend } from "../contracts.ts";

type FearGreed = NonNullable<MarketsSnapshot["fearGreed"]>;

// The same bands CNN uses.
export const BANDS = [
  { from: 0, to: 25, rating: "extreme fear" },
  { from: 25, to: 45, rating: "fear" },
  { from: 45, to: 55, rating: "neutral" },
  { from: 55, to: 75, rating: "greed" },
  { from: 75, to: 100, rating: "extreme greed" },
] as const;

export function ratingFor(score: number): string {
  return (BANDS.find((b) => score < b.to) ?? BANDS[4]).rating;
}

const MEANING: Record<string, string> = {
  "extreme fear":
    "Investors are very worried and many are selling. Prices can swing a lot. Selling in a panic often locks in losses, so check whether anything has changed at the companies you own before acting.",
  fear: "Investors are nervous. Expect your ISA to move around more than usual. This describes the crowd, not the companies you own.",
  neutral: "Investors are neither very worried nor very excited. The mood alone gives no reason to act.",
  greed: "Investors are confident and buying. Good for prices today, but it is easier to overpay. Be choosy about adding more.",
  "extreme greed":
    "Investors are very excited. Prices may already include a lot of good news, so a disappointment can hurt. A good time to check that no single holding has grown too big.",
};

export function meaningFor(rating: string): string {
  return MEANING[rating] ?? MEANING.neutral!;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

function score(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : null;
}

export function parseCnn(data: unknown): FearGreed | null {
  const fg = (data as { fear_and_greed?: Record<string, unknown> } | null)?.fear_and_greed;
  const now = score(fg?.score);
  if (!fg || now === null) return null;
  const said = typeof fg.rating === "string" ? fg.rating.toLowerCase().trim() : "";
  return {
    score: now,
    rating: BANDS.some((b) => b.rating === said) ? said : ratingFor(now),
    weekAgo: score(fg.previous_1_week),
    monthAgo: score(fg.previous_1_month),
    from: "cnn",
  };
}

const LONG_AVERAGE = 125; // about six months of trading days, as CNN uses

/**
 * Our stand-in for the index: the average of two 0 to 100 scores.
 * Worry: VIX 10 or lower scores 100, VIX 30 or higher scores 0.
 * Strength: S&P 500 10% below its 125-day average scores 0, level scores 50, 10% above scores 100.
 */
function estimateAt(vix: number[], sp500: number[], daysAgo: number): number | null {
  const v = vix.at(-1 - daysAgo);
  const end = sp500.length - daysAgo;
  if (v === undefined || end < LONG_AVERAGE) return null;
  const window = sp500.slice(end - LONG_AVERAGE, end);
  const average = window.reduce((a, b) => a + b, 0) / LONG_AVERAGE;
  if (!(average > 0)) return null;
  const worry = clamp(((30 - v) / 20) * 100);
  const strength = clamp(50 + (window.at(-1)! / average - 1) * 500);
  return Math.round((worry + strength) / 2);
}

export function estimateFearGreed(vix: number[], sp500: number[]): FearGreed | null {
  const now = estimateAt(vix, sp500, 0);
  if (now === null) return null;
  return {
    score: now,
    rating: ratingFor(now),
    weekAgo: estimateAt(vix, sp500, 5),
    monthAgo: estimateAt(vix, sp500, 21),
    from: "estimate",
  };
}

export function sortByMonth(trends: Trend[]): Trend[] {
  return [...trends].sort((a, b) => (b.month ?? -Infinity) - (a.month ?? -Infinity));
}

/** One line on where money seems to be going, from the one-month price changes. */
export function sectorStory(sorted: Trend[]): string | null {
  const known = sorted.filter((t) => t.month !== null);
  if (known.length < 4) return null;
  const pair = (t: Trend[]) => t.map((x) => x.name).join(" plus ");
  const top = known.slice(0, 2);
  const bottom = known.slice(-2).reverse();
  if (bottom[0]!.month! >= 0) {
    return `No sector has fallen this month. The strongest are ${pair(top)}; the slowest are ${pair(bottom)}.`;
  }
  if (top[0]!.month! <= 0) {
    return `No sector has risen this month. ${pair(bottom)} fell most; ${pair(top)} held up best.`;
  }
  const into = top.filter((t) => t.month! > 0);
  const out = bottom.filter((t) => t.month! < 0);
  return `Over the last month, money looks to be moving into ${pair(into)}, and out of ${pair(out)}.`;
}
