import { createHash } from "node:crypto";
import type { StockRef } from "../stocks.ts";
import { finnhub, hasFinnhub, type FinnhubNews } from "../sources/finnhub.ts";
import { fetchText, mapLimit, safeUrl, SourceError } from "../sources/http.ts";
import { googleNewsUrl, parseRss, type RssItem } from "./rss.ts";
import { WORLD_QUERIES, type Theme } from "./tone.ts";

export const PER_HOLDING = 5;
export const WORLD_MAX = 8;
const DAY = 86_400_000;

/** A story before it has a tone. theme is set for world news only. */
export interface Story extends RssItem {
  id: string;
  symbol: string | null;
  theme: Theme | null;
}

/** "Rolls-Royce Holdings plc" becomes "Rolls-Royce", which is what headlines use. */
export function shortName(name: string): string {
  const short = name
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(class [a-c]|incorporated|inc|corporation|corp|company|plc|ltd|limited|holdings?|group|n\.?v|s\.?a|ag|se)\b\.?/gi, " ")
    .replace(/^the\s/i, "")
    .replace(/[\s,.&]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return short || name;
}

const INDEXES = /\b(S&P 500|FTSE 100|FTSE 250|FTSE All-World|MSCI World|MSCI Emerging Markets|NASDAQ[- ]?100|Euro Stoxx 50|Russell 2000|DAX)\b/i;

/** What to search for: the index a fund follows, or the company's name. */
export function searchName(ref: StockRef): string {
  if (ref.kind === "stock") return shortName(ref.name);
  const index = ref.name.match(INDEXES)?.[1];
  return index ?? shortName(ref.name.replace(/\b(UCITS|ETF|ETC|ETP|acc|dist)\b/gi, " "));
}

const VAGUE = new Set(["bank", "global", "american", "general", "united", "first", "national", "royal", "british", "international", "standard"]);

/** Whole words only, so "Sage" does not match "message". "Apple's" still counts. */
function hasWords(title: string, words: string): boolean {
  const escaped = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(title);
}

function mentions(title: string, ref: StockRef): boolean {
  const name = searchName(ref).toLowerCase();
  const first = name.split(" ")[0]!;
  if (hasWords(title, name)) return true;
  const words = title.split(/[^\p{L}\p{N}.&-]+/u);
  if (ref.symbol.length >= 3 && words.includes(ref.symbol)) return true;
  return ref.kind === "stock" && first.length >= 4 && !VAGUE.has(first) && hasWords(title, first);
}

function tokens(title: string): Set<string> {
  return new Set(title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
}

/** True when three quarters of the words are shared, as when many sites carry one agency report. */
export function sameStory(a: string, b: string): boolean {
  const x = tokens(a);
  const y = tokens(b);
  const shared = [...x].filter((t) => y.has(t)).length;
  const all = x.size + y.size - shared;
  return all === 0 || shared / all >= 0.75;
}

/** Keeps stories inside the time window that have a safe link, and drops repeats. Order is unchanged. */
export function clean(items: RssItem[], days: number, now: number): RssItem[] {
  const out: RssItem[] = [];
  for (const item of items) {
    const age = now - Date.parse(item.publishedAt);
    const url = safeUrl(item.url);
    if (!url || !(age <= days * DAY && age > -DAY / 24)) continue;
    if (!out.some((o) => sameStory(o.title, item.title))) out.push({ ...item, url });
  }
  return out;
}

export function newestFirst<T extends { publishedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

function toStory(item: RssItem, symbol: string | null, theme: Theme | null): Story {
  const id = createHash("sha256").update(`${symbol ?? "world"}|${item.title.toLowerCase()}`).digest("hex").slice(0, 16);
  return { ...item, id, symbol, theme };
}

/** Stories naming the holding win over general market pieces that feeds mix in. */
export function pickCompany(items: RssItem[], ref: StockRef, days: number, now: number): Story[] {
  const fresh = clean(newestFirst(items), days, now);
  const named = fresh.filter((i) => mentions(i.title, ref));
  return (named.length > 0 ? named : fresh).slice(0, PER_HOLDING).map((i) => toStory(i, ref.symbol, null));
}

/** Takes turns between topics, so one busy topic does not fill the list. */
export function pickWorld(feeds: { theme: Theme; items: RssItem[] }[], days: number, now: number): Story[] {
  const queues = feeds.map((f) => clean(f.items, days, now).map((i) => toStory(i, null, f.theme)));
  const out: Story[] = [];
  const longest = Math.max(0, ...queues.map((q) => q.length));
  for (let i = 0; i < longest; i++) {
    for (const q of queues) {
      const s = q[i];
      if (s && out.length < WORLD_MAX && !out.some((o) => sameStory(o.title, s.title))) out.push(s);
    }
  }
  return newestFirst(out);
}

export function fromFinnhub(data: unknown): RssItem[] {
  if (!Array.isArray(data)) return [];
  return (data as Partial<FinnhubNews>[]).flatMap((n) => {
    if (!n || typeof n.headline !== "string" || !n.headline.trim() || typeof n.url !== "string") return [];
    if (typeof n.datetime !== "number" || !(n.datetime > 0 && n.datetime < 1e11)) return [];
    return [{
      title: n.headline.trim(),
      url: n.url,
      publisher: typeof n.source === "string" && n.source ? n.source : "Finnhub",
      publishedAt: new Date(n.datetime * 1000).toISOString(),
    }];
  });
}

async function google(query: string, days: 1 | 7): Promise<RssItem[]> {
  const xml = await fetchText(googleNewsUrl(query, days), { sourceName: "Google News", revalidate: 1800 });
  // A block or consent page is not a feed, and must not look like "no news".
  if (!/<(rss|channel)\b/i.test(xml)) throw new SourceError("Google News");
  return parseRss(xml);
}

async function forHolding(ref: StockRef, days: 1 | 7, now: number): Promise<Story[]> {
  if (ref.finnhub && ref.kind === "stock" && hasFinnhub()) {
    const day = (t: number) => new Date(t).toISOString().slice(0, 10);
    try {
      const picked = pickCompany(fromFinnhub(await finnhub.news(ref.finnhub, day(now - days * DAY), day(now))), ref, days, now);
      if (picked.length > 0) return picked;
    } catch {
      // Google News is the fallback.
    }
  }
  const query = ref.kind === "fund" ? searchName(ref) : `${searchName(ref)} shares`;
  return pickCompany(await google(query, days), ref, days, now);
}

export interface Collected {
  company: Story[];
  world: Story[];
  failed: string[];
  worldFailed: number;
}

export async function collect(refs: StockRef[], days: 1 | 7, now: number): Promise<Collected> {
  const [company, world] = await Promise.all([
    mapLimit(refs, 4, (r) => forHolding(r, days, now)),
    mapLimit(WORLD_QUERIES, 4, async (q) => ({ theme: q.theme, items: await google(q.query, days) })),
  ]);
  return {
    // Keyed by id, because one company can be held on two exchanges under the same symbol.
    company: newestFirst([...new Map(company.flatMap((c) => c ?? []).map((s) => [s.id, s])).values()]),
    world: pickWorld(world.filter((w) => w !== null), days, now),
    failed: refs.filter((_, i) => company[i] === null).map((r) => r.symbol),
    worldFailed: world.filter((w) => w === null).length,
  };
}
