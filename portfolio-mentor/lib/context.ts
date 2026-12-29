import type { PortfolioSnapshot } from "./types.ts";
import { getPortfolio } from "./trading212.ts";
import { toHoldings, type Holding } from "./portfolio.ts";
import { refsFromPositions, type StockRef } from "./stocks.ts";

export interface PortfolioContext {
  snapshot: PortfolioSnapshot;
  holdings: Holding[];
  refs: StockRef[];
  /** True while the app shows sample data. Every feature then uses its own sample data too. */
  sample: boolean;
}

/** Everything a feature needs to know about the portfolio. Throws Trading212Error. */
export async function loadContext(): Promise<PortfolioContext> {
  const snapshot = await getPortfolio();
  return {
    snapshot,
    holdings: toHoldings(snapshot.positions),
    refs: refsFromPositions(snapshot.positions),
    sample: snapshot.source === "sample",
  };
}
