import type { Position } from "./types.ts";

export interface Holding {
  symbol: string;
  name: string;
  quantity: number;
  priceCurrency: string;
  averagePrice: number;
  currentPrice: number;
  value: number;
  cost: number;
  pnl: number;
  pnlPercent: number;
  weightPercent: number;
}

/** "AAPL_US_EQ" -> "AAPL", "VUSAl_EQ" -> "VUSA" (lowercase l marks London). */
export function cleanTicker(ticker: string): string {
  const base = ticker.split("_")[0] ?? ticker;
  return base.replace(/l$/, "");
}

export function toHoldings(positions: Position[]): Holding[] {
  const total = positions.reduce((s, p) => s + p.walletImpact.currentValue, 0);
  return positions
    .map((p) => {
      const { currentValue, totalCost, unrealizedProfitLoss } = p.walletImpact;
      return {
        symbol: cleanTicker(p.instrument.ticker),
        name: p.instrument.name,
        quantity: p.quantity,
        priceCurrency: p.instrument.currency,
        averagePrice: p.averagePricePaid,
        currentPrice: p.currentPrice,
        value: currentValue,
        cost: totalCost,
        pnl: unrealizedProfitLoss,
        pnlPercent: totalCost > 0 ? (unrealizedProfitLoss / totalCost) * 100 : 0,
        weightPercent: total > 0 ? (currentValue / total) * 100 : 0,
      };
    })
    .sort((a, b) => b.value - a.value);
}

export function formatMoney(value: number, currency: string): string {
  if (currency === "GBX") {
    return `${value.toLocaleString("en-GB", { maximumFractionDigits: 2 })}p`;
  }
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(value);
}

export function formatSigned(value: number, currency: string): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatMoney(Math.abs(value), currency)}`;
}

export function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}
