import type { EarningsEvent } from "../contracts.ts";
import { addDays } from "./dates.ts";

/** Moves a weekend date on to Monday, since companies report on working days. */
function workday(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 6 ? addDays(date, 2) : day === 0 ? addDays(date, 1) : date;
}

export function sampleEvents(today: string): EarningsEvent[] {
  const event = (
    symbol: string, name: string, days: number,
    eps: [number, number | null], revenue: [number, number | null],
  ): EarningsEvent => ({
    symbol, name, date: workday(addDays(today, days)), time: "after close",
    epsEstimate: eps[0], epsActual: eps[1], revenueEstimate: revenue[0], revenueActual: revenue[1],
  });
  return [
    event("MSFT", "Microsoft", 9, [3.22, null], [69.1e9, null]),
    event("NVDA", "NVIDIA", 53, [0.92, null], [41.5e9, null]),
    event("TSLA", "Tesla", 71, [0.61, null], [26.2e9, null]),
    event("TSLA", "Tesla", -20, [0.58, 0.52], [25.6e9, 25.1e9]),
    event("NVDA", "NVIDIA", -38, [0.84, 0.89], [37.4e9, 39.3e9]),
  ];
}
