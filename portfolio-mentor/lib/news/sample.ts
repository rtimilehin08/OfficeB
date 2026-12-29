import type { NewsDigest, NewsItem, Tone } from "../contracts.ts";

// Made-up stories for the sample portfolio. [holding, hours ago, tone, headline, reason, knock-on]
const STORIES: [string | null, number, Tone, string, string, string | null][] = [
  ["NVDA", 2, "bullish", "NVIDIA beats sales forecasts as demand for AI chips stays strong", "It sold more than experts expected, which usually lifts the share price.", "Microsoft buys many of these chips, so strong demand could be a good sign for MSFT too."],
  ["TSLA", 3, "bearish", "Tesla deliveries fall short of expectations", "It handed over fewer cars than hoped, so sales may be lower.", "Lower sales could force price cuts, which would shrink its profit on each car."],
  ["RR", 5, "bullish", "Rolls-Royce raises profit guidance for the year", "The company now expects to earn more than it said before.", "Busy airlines mean more engine servicing, so this could last beyond one quarter."],
  ["VUSA", 6, "neutral", "S&P 500 ends the day little changed", "Your fund follows these 500 large US companies, and they barely moved.", null],
  ["MSFT", 9, "bullish", "Microsoft cloud growth tops estimates", "Cloud means renting out computing power. It is a big source of Microsoft's profit.", "More cloud growth means more spending on chips, which could also help NVDA."],
  ["NVDA", 14, "bearish", "New export limits could affect NVIDIA chip sales abroad", "Export limits are rules on what can be sold overseas, so some sales may be lost.", "MSFT could wait longer for chips, and your fund VUSA would feel a small part of any fall."],
  ["TSLA", 40, "bearish", "Analyst downgrades Tesla on rising competition", "A downgrade means an expert now likes the shares less than before.", "Other experts could follow, which would add more pressure on the price."],
  ["MSFT", 62, "neutral", "Microsoft announces date for its next results", "This is only a date for the diary. It does not change how the company is doing.", null],
  ["RR", 90, "bullish", "Rolls-Royce wins long-term engine service contract", "A long contract means steady income for years.", "It makes future profits easier to predict, which investors tend to pay more for."],
  [null, 4, "neutral", "Bank of England holds interest rates", "The cost of borrowing stays the same, so there is little change for your holdings.", null],
  [null, 8, "bullish", "US inflation cools for a second month", "Prices are rising more slowly. Interest rates could come down, which usually helps shares like NVDA and MSFT.", "Cheaper borrowing could help fast-growing companies like NVDA the most."],
  [null, 30, "bearish", "New tariffs announced on imported car parts", "Tariffs are taxes on imports. They could raise costs for car makers like Tesla.", "Tesla could raise prices to cover it, and dearer cars could mean fewer sales."],
  [null, 75, "bearish", "Oil prices climb on supply worries", "Dearer fuel raises costs for airlines, which are important customers of Rolls-Royce.", "If airlines fly less, Rolls-Royce earns less from servicing engines."],
];

export function sampleNews(days: 1 | 7, now: number): NewsDigest {
  const items: NewsItem[] = STORIES.map(([symbol, hours, tone, title, reason, knockOn], i) => ({
    id: `sample-${i + 1}`,
    symbol,
    title,
    url: `https://example.com/sample-story-${i + 1}`,
    publisher: "Sample News",
    publishedAt: new Date(now - hours * 3_600_000).toISOString(),
    tone,
    reason,
    knockOn,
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
