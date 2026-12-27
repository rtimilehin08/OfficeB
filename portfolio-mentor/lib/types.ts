// Shapes returned by the Trading 212 Public API (v0).
// Source: https://docs.trading212.com/_bundle/api.yaml

export interface AccountSummary {
  id: number;
  currency: string;
  totalValue: number;
  cash: {
    availableToTrade: number;
    inPies: number;
    reservedForOrders: number;
  };
  investments: {
    currentValue: number;
    totalCost: number;
    unrealizedProfitLoss: number;
    realizedProfitLoss: number;
  };
}

export interface Position {
  instrument: {
    ticker: string;
    name: string;
    isin: string;
    currency: string;
  };
  quantity: number;
  quantityAvailableForTrading: number;
  quantityInPies: number;
  averagePricePaid: number;
  currentPrice: number;
  createdAt: string;
  walletImpact: {
    currency: string;
    currentValue: number;
    totalCost: number;
    unrealizedProfitLoss: number;
    fxImpact: number | null;
  };
}

export interface PortfolioSnapshot {
  summary: AccountSummary;
  positions: Position[];
  source: "live" | "demo" | "sample";
  fetchedAt: string;
}
