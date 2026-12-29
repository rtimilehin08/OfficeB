import type { PortfolioContext } from "../context.ts";
import { toHoldings, type Holding } from "../portfolio.ts";
import { toStockRef, type StockRef } from "../stocks.ts";

export interface Slice {
  label: string;
  value: number;
  /** Share of the money invested, not counting cash. */
  percent: number;
}

export interface Row extends Holding {
  market: StockRef["market"];
  kind: StockRef["kind"];
}

export interface Breakdown {
  currency: string;
  total: number;
  invested: number;
  pnl: number;
  pnlPercent: number;
  cash: number;
  /** Cash set aside in pies or waiting on orders. */
  cashSetAside: number;
  rows: Row[];
  best: Row | null;
  worst: Row | null;
  byMarket: Slice[];
  byKind: Slice[];
}

const MARKET_NAMES: Record<StockRef["market"], string> = {
  US: "United States",
  UK: "United Kingdom",
  EU: "Europe",
  OTHER: "Other",
};

function split(rows: Row[], label: (r: Row) => string): Slice[] {
  const total = rows.reduce((s, r) => s + r.value, 0);
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(label(r), (sums.get(label(r)) ?? 0) + r.value);
  return [...sums]
    .map(([name, value]) => ({ label: name, value, percent: total > 0 ? (value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
}

export function breakdown({ snapshot }: Pick<PortfolioContext, "snapshot">): Breakdown {
  const { summary, positions } = snapshot;
  const total = positions.reduce((s, p) => s + p.walletImpact.currentValue, 0);
  const rows = positions
    .map((p): Row => {
      const { symbol, market, kind } = toStockRef(p.instrument.ticker, p.instrument.name);
      const holding = toHoldings([p])[0]!;
      return { ...holding, symbol, market, kind, weightPercent: total > 0 ? (holding.value / total) * 100 : 0 };
    })
    .sort((a, b) => b.value - a.value);
  const ranked = [...rows].sort((a, b) => b.pnlPercent - a.pnlPercent);
  const { investments: inv, cash } = summary;
  return {
    currency: summary.currency,
    total: summary.totalValue,
    invested: inv.totalCost,
    pnl: inv.unrealizedProfitLoss,
    pnlPercent: inv.totalCost > 0 ? (inv.unrealizedProfitLoss / inv.totalCost) * 100 : 0,
    cash: cash.availableToTrade,
    cashSetAside: cash.inPies + cash.reservedForOrders,
    rows,
    best: ranked[0] ?? null,
    worst: ranked.length > 1 ? ranked.at(-1)! : null,
    byMarket: split(rows, (r) => MARKET_NAMES[r.market]),
    byKind: split(rows, (r) => (r.kind === "fund" ? "Funds" : "Single companies")),
  };
}
