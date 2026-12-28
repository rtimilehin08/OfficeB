import type { NewsItem, Tone } from "../contracts.ts";

export interface NewsView {
  range: "today" | "week";
  tone: Tone | null;
}

type Params = Record<string, string | string[] | undefined>;

/** Anything unexpected in the address falls back to today, with every tone. */
export function parseView(params: Params): NewsView {
  const { range, tone } = params;
  return {
    range: range === "week" ? "week" : "today",
    tone: tone === "bullish" || tone === "bearish" || tone === "neutral" ? tone : null,
  };
}

export function viewHref({ range, tone }: NewsView): string {
  const q = new URLSearchParams();
  if (range === "week") q.set("range", range);
  if (tone) q.set("tone", tone);
  return q.size > 0 ? `/news?${q}` : "/news";
}

export function countTones(items: NewsItem[]): Record<Tone, number> {
  const n = { bullish: 0, bearish: 0, neutral: 0 };
  for (const i of items) n[i.tone]++;
  return n;
}

/** Groups keep the order of the stories, so the holding with the newest story comes first. */
export function groupByHolding(items: NewsItem[]): { symbol: string; items: NewsItem[] }[] {
  const groups = new Map<string, NewsItem[]>();
  for (const i of items) {
    const symbol = i.symbol ?? "Other";
    groups.set(symbol, [...(groups.get(symbol) ?? []), i]);
  }
  return [...groups].map(([symbol, list]) => ({ symbol, items: list }));
}
