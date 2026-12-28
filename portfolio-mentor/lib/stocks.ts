import type { Position } from "./types.ts";

export interface StockRef {
  /** Short label shown in the app, such as "AAPL" or "RR". */
  symbol: string;
  name: string;
  market: "US" | "UK" | "EU" | "OTHER";
  kind: "stock" | "fund";
  /** Symbol for Yahoo price charts. Null when the exchange is unknown. */
  yahoo: string | null;
  /** Symbol for Finnhub. Its free plan covers US listings only. */
  finnhub: string | null;
}

// Trading 212 marks a non-US exchange with one lowercase letter after the ticker.
const EXCHANGES: Record<string, { market: "UK" | "EU"; suffix: string }> = {
  l: { market: "UK", suffix: ".L" },
  d: { market: "EU", suffix: ".DE" },
  p: { market: "EU", suffix: ".PA" },
  a: { market: "EU", suffix: ".AS" },
};

// Trading 212 often shortens fund names, such as "Vanguard S&P 500 (Acc)".
const FUND = /\b(ETF|ETC|ETP|UCITS|index fund|iShares|Vanguard|SPDR)\b|\((Acc|Dist)\)/i;

export function toStockRef(ticker: string, name: string): StockRef {
  const kind = FUND.test(name) ? "fund" : "stock";
  const us = ticker.match(/^(.+)_US_EQ$/);
  if (us) {
    const parts = us[1]!.split("_"); // BRK_B_US_EQ
    return {
      symbol: parts.join("."),
      name,
      market: "US",
      kind,
      yahoo: parts.join("-"),
      finnhub: parts.join("."),
    };
  }
  const base = ticker.replace(/_EQ$/, "");
  const m = base.match(/^([A-Z0-9.]+)([a-z])$/);
  const exchange = m ? EXCHANGES[m[2]!] : undefined;
  if (m && exchange) {
    const symbol = m[1]!.replace(/\.$/, "");
    return {
      symbol,
      name,
      market: exchange.market,
      kind,
      yahoo: symbol.replace(/\./g, "-") + exchange.suffix,
      finnhub: null,
    };
  }
  return { symbol: base.split("_")[0] ?? base, name, market: "OTHER", kind, yahoo: null, finnhub: null };
}

export function refsFromPositions(positions: Position[]): StockRef[] {
  return positions.map((p) => toStockRef(p.instrument.ticker, p.instrument.name));
}
