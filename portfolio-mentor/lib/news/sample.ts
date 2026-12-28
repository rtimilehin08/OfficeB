import type { NewsDigest, NewsItem, Tone } from "../contracts.ts";

// Made-up stories for the sample portfolio. [holding, hours ago, tone, headline, reason]
const STORIES: [string | null, number, Tone, string, string][] = [
  ["NVDA", 2, "bullish", "NVIDIA beats sales forecasts as demand for AI chips stays strong", "It sold more than experts expected, which usually lifts the share price."],
  ["TSLA", 3, "bearish", "Tesla deliveries fall short of expectations", "It handed over fewer cars than hoped, so sales may be lower."],
  ["RR", 5, "bullish", "Rolls-Royce raises profit guidance for the year", "The company now expects to earn more than it said before."],
  ["VUSA", 6, "neutral", "S&P 500 ends the day little changed", "Your fund follows these 500 large US companies, and they barely moved."],
  ["MSFT", 9, "bullish", "Microsoft cloud growth tops estimates", "Cloud means renting out computing power. It is a big source of Microsoft's profit."],
  ["NVDA", 14, "bearish", "New export limits could affect NVIDIA chip sales abroad", "Export limits are rules on what can be sold overseas, so some sales may be lost."],
  ["TSLA", 40, "bearish", "Analyst downgrades Tesla on rising competition", "A downgrade means an expert now likes the shares less than before."],
  ["MSFT", 62, "neutral", "Microsoft announces date for its next results", "This is only a date for the diary. It does not change how the company is doing."],
  ["RR", 90, "bullish", "Rolls-Royce wins long-term engine service contract", "A long contract means steady income for years."],
  [null, 4, "neutral", "Bank of England holds interest rates", "The cost of borrowing stays the same, so there is little change for your holdings."],
  [null, 8, "bullish", "US inflation cools for a second month", "Prices are rising more slowly. Interest rates could come down, which usually helps shares like NVDA and MSFT."],
  [null, 30, "bearish", "New tariffs announced on imported car parts", "Tariffs are taxes on imports. They could raise costs for car makers like Tesla."],
  [null, 75, "bearish", "Oil prices climb on supply worries", "Dearer fuel raises costs for airlines, which are important customers of Rolls-Royce."],
];

export function sampleNews(days: 1 | 7, now: number): NewsDigest {
  const items: NewsItem[] = STORIES.map(([symbol, hours, tone, title, reason], i) => ({
    id: `sample-${i + 1}`,
    symbol,
    title,
    url: `https://example.com/sample-story-${i + 1}`,
    publisher: "Sample News",
    publishedAt: new Date(now - hours * 3_600_000).toISOString(),
    tone,
    reason,
  })).filter((s) => now - Date.parse(s.publishedAt) <= days * 86_400_000);
  return {
    source: "sample",
    days,
    taggedBy: "sample",
    company: items.filter((i) => i.symbol !== null),
    world: items.filter((i) => i.symbol === null),
    notes: [],
  };
}
