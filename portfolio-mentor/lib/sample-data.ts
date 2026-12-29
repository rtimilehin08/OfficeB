import type { AccountSummary, Position } from "./types.ts";

// Made-up numbers so the app works before you add your API key.
function pos(
  ticker: string,
  name: string,
  currency: string,
  quantity: number,
  averagePricePaid: number,
  currentPrice: number,
  totalCost: number,
  currentValue: number,
): Position {
  return {
    instrument: { ticker, name, isin: "SAMPLE", currency },
    quantity,
    quantityAvailableForTrading: quantity,
    quantityInPies: 0,
    averagePricePaid,
    currentPrice,
    createdAt: "2025-01-15T10:00:00Z",
    walletImpact: {
      currency: "GBP",
      currentValue,
      totalCost,
      unrealizedProfitLoss: currentValue - totalCost,
      fxImpact: null,
    },
  };
}

export const samplePositions: Position[] = [
  pos("NVDA_US_EQ", "NVIDIA", "USD", 12, 98.4, 142.1, 930.0, 1342.5),
  pos("MSFT_US_EQ", "Microsoft", "USD", 3, 410.2, 455.8, 975.6, 1081.3),
  pos("VUSAl_EQ", "Vanguard S&P 500 UCITS ETF", "GBP", 15, 88.1, 96.4, 1321.5, 1446.0),
  pos("TSLA_US_EQ", "Tesla", "USD", 4, 310.0, 255.3, 980.0, 807.1),
  pos("RRl_EQ", "Rolls-Royce Holdings", "GBX", 120, 520.0, 1088.0, 624.0, 1305.6),
];

const totalCost = samplePositions.reduce((s, p) => s + p.walletImpact.totalCost, 0);
const currentValue = samplePositions.reduce((s, p) => s + p.walletImpact.currentValue, 0);

export const sampleSummary: AccountSummary = {
  id: 0,
  currency: "GBP",
  totalValue: currentValue + 250,
  cash: { availableToTrade: 250, inPies: 0, reservedForOrders: 0 },
  investments: {
    currentValue,
    totalCost,
    unrealizedProfitLoss: currentValue - totalCost,
    realizedProfitLoss: 84.2,
  },
};
