import type { Fundamentals, InsiderActivity } from "../contracts.ts";

// Made-up figures, used only while the portfolio is sample data. Holdings match lib/sample-data.ts prices.
type Row = [
  name: string, sector: string, price: number, day: number, capMillions: number,
  pe: number | null, ps: number | null, pb: number | null,
  revenueGrowth: number | null, epsGrowth: number | null, margin: number | null, debt: number | null,
  dividend: number | null, high: number | null, low: number | null,
  analysts: [buy: number, hold: number, sell: number] | null,
];

const ROWS: Record<string, Row> = {
  NVDA: ["NVIDIA", "Semiconductors", 142.1, 1.8, 3_460_000, 46, 25.5, 48, 85, 110, 55, 0.15, 0.03, 153, 76, [58, 6, 1]],
  MSFT: ["Microsoft", "Technology", 455.8, 0.4, 3_390_000, 35, 12.6, 11, 15, 13, 36, 0.33, 0.7, 468, 385, [52, 6, 0]],
  VUSA: ["Vanguard S&P 500 UCITS ETF", "Fund", 96.4, 0.2, 36_000, null, null, null, null, null, null, null, 1.1, 98.7, 79.5, null],
  TSLA: ["Tesla", "Automobiles", 255.3, -2.6, 820_000, 118, 8.6, 11.2, -1, -48, 7, 0.18, null, 420, 165, [18, 20, 13]],
  RR: ["Rolls-Royce Holdings", "Aerospace & Defense", 1088, 0.9, 92_000, 34, 4.7, 30, 14, 38, 13, 1.6, 0.9, 1140, 540, [12, 5, 1]],
  AMD: ["AMD", "Semiconductors", 128.4, 0.9, 208_000, 88, 7.6, 3.6, 18, 60, 8, 0.04, null, 187, 94, [34, 14, 0]],
  INTC: ["Intel", "Semiconductors", 22.6, -0.7, 98_000, null, 1.9, 1, -4, null, -30, 0.5, null, 37, 18, [2, 32, 8]],
  AVGO: ["Broadcom", "Semiconductors", 212.5, 1.1, 998_000, 62, 18.4, 14, 34, 22, 30, 0.95, 1.1, 251, 138, [38, 4, 0]],
  GOOGL: ["Alphabet", "Media", 176.2, 0.3, 2_150_000, 21, 5.9, 6.2, 13, 34, 30, 0.08, 0.5, 207, 142, [55, 11, 0]],
  AAPL: ["Apple", "Technology", 214.7, -0.2, 3_210_000, 33, 8.1, 48, 5, 8, 24, 1.5, 0.5, 260, 169, [28, 16, 4]],
  AMZN: ["Amazon", "Retail", 205.9, 0.6, 2_180_000, 34, 3.4, 7.1, 10, 75, 10, 0.25, null, 242, 151, [64, 4, 0]],
  F: ["Ford", "Automobiles", 10.9, 0.5, 43_000, 9, 0.24, 1, 2, -20, 2.7, 3.5, 5.6, 14.8, 8.5, [5, 15, 5]],
  GM: ["General Motors", "Automobiles", 49.8, 0.8, 48_000, 7, 0.26, 0.75, 6, 12, 4, 2, 1.2, 61, 39, [14, 10, 3]],
  JPM: ["JPMorgan Chase", "Banking", 263, 0.4, 731_000, 13, 4.2, 2.2, 6, 11, 32, null, 2.1, 280, 191, [15, 10, 1]],
  JNJ: ["Johnson & Johnson", "Pharmaceuticals", 154.6, 0.1, 372_000, 17, 4.1, 4.8, 4, 5, 21, 0.55, 3.3, 169, 141, [13, 12, 1]],
  XOM: ["Exxon Mobil", "Energy", 109.2, -0.5, 471_000, 14, 1.4, 1.8, -2, -8, 9.6, 0.15, 3.6, 126, 98, [14, 10, 1]],
  PG: ["Procter & Gamble", "Consumer products", 164.8, 0.1, 386_000, 26, 4.6, 7.4, 1, 6, 18, 0.65, 2.5, 180, 153, [15, 10, 0]],
  CAT: ["Caterpillar", "Machinery", 352.4, 0.7, 166_000, 17, 2.6, 9.2, -4, -6, 15.5, 2.1, 1.6, 418, 267, [11, 13, 3]],
};

const PEERS: Record<string, string[]> = {
  NVDA: ["AMD", "AVGO", "INTC"], AMD: ["NVDA", "INTC", "AVGO"], INTC: ["AMD", "NVDA", "AVGO"], AVGO: ["NVDA", "AMD", "INTC"],
  MSFT: ["GOOGL", "AAPL", "AMZN"], GOOGL: ["MSFT", "AMZN", "AAPL"], AAPL: ["MSFT", "GOOGL"], AMZN: ["GOOGL", "MSFT"],
  TSLA: ["GM", "F"], F: ["GM", "TSLA"], GM: ["F", "TSLA"],
  RR: ["CAT"], CAT: ["RR"],
};

// buys, sells, net shares, days since the latest trade
const INSIDERS: Record<string, [number, number, number, number]> = {
  NVDA: [0, 7, -420_000, 6],
  MSFT: [1, 2, -9_500, 19],
  TSLA: [0, 4, -85_000, 11],
  GM: [2, 1, 14_000, 23],
  INTC: [3, 0, 41_000, 15],
};

export const SAMPLE_SYMBOLS: string[] = Object.keys(ROWS);

export function sampleFundamentals(symbol: string): Fundamentals | null {
  const r = Object.hasOwn(ROWS, symbol) ? ROWS[symbol] : undefined;
  if (!r) return null;
  const [name, sector, price, dayChangePercent, marketCapMillions, pe, priceToSales, priceToBook, revenueGrowth,
    epsGrowth, netMargin, debtToEquity, dividendYield, week52High, week52Low, a] = r;
  return {
    source: "sample", symbol, name, sector,
    currency: symbol === "RR" ? "GBX" : symbol === "VUSA" ? "GBP" : "USD",
    price, dayChangePercent, marketCapMillions, pe, priceToSales, priceToBook, revenueGrowth, epsGrowth,
    netMargin, debtToEquity, dividendYield, week52High, week52Low,
    analysts: a && { buy: a[0], hold: a[1], sell: a[2] },
  };
}

export function samplePeers(symbol: string): string[] {
  return Object.hasOwn(PEERS, symbol) ? [...PEERS[symbol]!] : [];
}

/** Null where a real account would have no data either: London listings and unknown tickers. */
export function sampleInsiders(symbol: string, now = Date.now()): InsiderActivity | null {
  if (!Object.hasOwn(ROWS, symbol) || symbol === "RR" || symbol === "VUSA") return null;
  const r = Object.hasOwn(INSIDERS, symbol) ? INSIDERS[symbol] : undefined;
  if (!r) return { symbol, buys: 0, sells: 0, netShares: 0, latest: null };
  return {
    symbol, buys: r[0], sells: r[1], netShares: r[2],
    latest: new Date(now - r[3] * 86_400_000).toISOString().slice(0, 10),
  };
}
