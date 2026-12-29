import type { NewsItem, Tone } from "../contracts.ts";
import { formatMoney, type Holding } from "../portfolio.ts";
import { PICK_SECTORS, sectorOf } from "../reports/score.ts";
import type { StockRef } from "../stocks.ts";

const US_FUND = /S&P 500|NASDAQ|MSCI World|All-World|\bUSA?\b/i;
const EXAMPLE_MOVE = 5;

/** "22.4% of your money. If it moves 5%, your total changes by about £67." */
export function moneyAtStake(h: Pick<Holding, "value" | "weightPercent">, currency: string): string {
  return `${h.weightPercent.toFixed(1)}% of your money. If it moves ${EXAMPLE_MOVE}%, your total changes by about ${formatMoney((h.value * EXAMPLE_MOVE) / 100, currency)}.`;
}

/** Money per short code, as the news uses it. Two holdings with the same code count together. */
export function moneyBySymbol(held: { ref: StockRef; holding: Holding }[]): Map<string, Pick<Holding, "value" | "weightPercent">> {
  const out = new Map<string, { value: number; weightPercent: number }>();
  for (const { ref, holding } of held) {
    const m = out.get(ref.symbol) ?? { value: 0, weightPercent: 0 };
    out.set(ref.symbol, { value: m.value + holding.value, weightPercent: m.weightPercent + holding.weightPercent });
  }
  return out;
}

/** Without AI, the knock-on effect comes from what else is owned: shares in the same sector, then funds. */
export function companyKnockOn(ref: StockRef, refs: StockRef[], tone: Tone): string | null {
  if (tone === "neutral") return null;
  const way = tone === "bullish" ? "up" : "down";
  if (ref.kind === "fund") return null;
  const sector = sectorOf(ref);
  const peers = sector ? refs.filter((r) => r !== ref && r.kind === "stock" && sectorOf(r) === sector) : [];
  if (peers.length > 0) {
    const name = PICK_SECTORS.find((s) => s.etf === sector)!.name.toLowerCase();
    const list = peers.slice(0, 3).map((r) => r.symbol).join(", ");
    return `${list} ${peers.length === 1 ? "is" : "are"} also in ${name}, so big news here could pull ${peers.length === 1 ? "it" : "them"} ${way} too.`;
  }
  const funds = ref.market === "US" ? refs.filter((r) => r.kind === "fund" && US_FUND.test(r.name)) : [];
  if (funds.length > 0) return `Your fund ${funds[0]!.symbol} holds many US companies. If this is one of them, the fund feels a small part of it.`;
  return null;
}

export interface Section {
  shown: NewsItem[];
  more: NewsItem[];
}

const PER_HOLDING = 2;

/**
 * One tone's stories, biggest holding first, then world news. Two per holding are shown first,
 * so one busy company does not fill the page.
 */
export function sectionFor(items: NewsItem[], tone: Tone, weights: ReadonlyMap<string, number>, limit = 8): Section {
  const weight = (i: NewsItem) => (i.symbol === null ? -1 : (weights.get(i.symbol) ?? 0));
  const mine = items.filter((i) => i.tone === tone).sort((a, b) => weight(b) - weight(a));
  const seen = new Map<string | null, number>();
  const shown: NewsItem[] = [];
  const more: NewsItem[] = [];
  for (const i of mine) {
    const n = seen.get(i.symbol) ?? 0;
    seen.set(i.symbol, n + 1);
    (n < PER_HOLDING && shown.length < limit ? shown : more).push(i);
  }
  return { shown, more };
}

/** The holdings with this kind of news and how much of the money they hold. */
export function touched(items: NewsItem[], tone: Tone, weights: ReadonlyMap<string, number>): { symbols: string[]; percent: number } {
  const symbols = [...new Set(items.filter((i) => i.tone === tone && i.symbol !== null).map((i) => i.symbol!))]
    .sort((a, b) => (weights.get(b) ?? 0) - (weights.get(a) ?? 0));
  return { symbols, percent: symbols.reduce((s, x) => s + (weights.get(x) ?? 0), 0) };
}
