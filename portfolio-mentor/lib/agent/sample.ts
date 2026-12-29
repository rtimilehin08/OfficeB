import type { Performance } from "./rules.ts";

export const samplePerformance: Record<string, Performance> = {
  NVDA: { month: 4.2, quarter: 14.5, versusAverage: 18, belowHigh: 6 },
  MSFT: { month: -3.1, quarter: 2.4, versusAverage: 5, belowHigh: 16 },
  RR: { month: 2.8, quarter: 11.2, versusAverage: 21, belowHigh: 3 },
  TSLA: { month: -9.4, quarter: -18.6, versusAverage: -12, belowHigh: 34 },
  VUSA: { month: 1.1, quarter: 3.6, versusAverage: 7, belowHigh: 2 },
};
