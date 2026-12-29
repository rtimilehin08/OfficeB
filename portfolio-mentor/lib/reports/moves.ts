export interface Move {
  symbol: string;
  name: string;
  /** Null when its market has not traded today. */
  percent: number | null;
}

/** Holdings that moved at least this much today go in the afternoon alert. */
export const BIG_MOVE = 5;

export function bigMoves(moves: Move[]) {
  return moves
    .flatMap((m) => (m.percent === null ? [] : [{ ...m, percent: m.percent }]))
    .filter((m) => Math.abs(m.percent) >= BIG_MOVE)
    .sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent));
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Today's change from a Finnhub quote. Null on a day the market has not traded, so old moves never alert. */
export function moveFromQuote(q: { dp?: number | null; t?: number }, now: Date): number | null {
  if (typeof q.dp !== "number" || !Number.isFinite(q.dp) || !q.t) return null;
  return day(q.t * 1000) === day(now.getTime()) ? q.dp : null;
}

export interface DayChart {
  chart?: {
    result?: {
      meta?: { regularMarketPrice?: number; regularMarketTime?: number };
      timestamp?: number[];
      indicators?: { quote?: { close?: (number | null)[] }[] };
    }[] | null;
  };
}

/** Today's change from a Yahoo daily chart: the latest price against the last close before today. */
export function moveFromChart(data: DayChart, now: Date): number | null {
  const r = data.chart?.result?.[0];
  const price = r?.meta?.regularMarketPrice;
  const at = r?.meta?.regularMarketTime;
  const today = day(now.getTime());
  if (typeof price !== "number" || !at || day(at * 1000) !== today) return null;
  const closes = r?.indicators?.quote?.[0]?.close ?? [];
  const before = closes.filter((c, i) => {
    const t = r?.timestamp?.[i];
    return typeof c === "number" && t !== undefined && day(t * 1000) < today;
  });
  const previous = before.at(-1);
  return previous ? ((price - previous) / previous) * 100 : null;
}
