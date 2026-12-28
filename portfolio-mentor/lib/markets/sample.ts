import type { MarketsSnapshot, Trend } from "../contracts.ts";
import { changeOver } from "../sources/yahoo.ts";
import { INDEXES, SECTOR_FUNDS } from "./info.ts";
import { sortByMonth } from "./mood.ts";

// Made-up end price and three-month change for each index, in the order of INDEXES.
const INDEX_SHAPES: [number, number][] = [
  [6120, 0.06], [21900, 0.09], [8640, 0.03], [20850, -0.02], [16.4, -0.12], [1.271, 0.01], [2710, 0.05], [74.2, -0.07],
];
// Three-month change for each sector, in the order of SECTOR_FUNDS.
const SECTOR_SHAPES = [0.13, 0.08, -0.03, -0.1, 0.05, 0.03, -0.02, 0.02, -0.05, -0.07, 0.1];

function trend(symbol: string, name: string, end: number, change: number, seed: number): Trend {
  const start = end / (1 + change);
  const points = Array.from({ length: 63 }, (_, i) => {
    const t = i / 62;
    const wave = Math.sin(i * 0.55 + seed) * 0.008 + Math.sin(i * 0.17 + seed * 2) * 0.012;
    return (start + (end - start) * t) * (1 + wave * (1 - t)); // the wave fades so the last point is exactly "end"
  });
  return {
    symbol, name, price: end, points,
    day: changeOver(points, 1), week: changeOver(points, 5), month: changeOver(points, 21),
  };
}

export function sampleMarkets(): MarketsSnapshot {
  return {
    source: "sample",
    fearGreed: { score: 62, rating: "greed", weekAgo: 55, monthAgo: 41, from: "sample" },
    indexes: INDEXES.map((m, i) => trend(m.symbol, m.name, INDEX_SHAPES[i]![0], INDEX_SHAPES[i]![1], i)),
    sectors: sortByMonth(SECTOR_FUNDS.map((s, i) => trend(s.symbol, s.name, 100 + i * 7, SECTOR_SHAPES[i]!, i + 8))),
    notes: [],
  };
}
