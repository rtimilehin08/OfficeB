import { createHash } from "node:crypto";
import type { NewsDigest, NewsItem } from "../contracts.ts";
import type { PortfolioContext } from "../context.ts";
import type { StockRef } from "../stocks.ts";
import { cached } from "../cache.ts";
import { askAI, hasAI } from "../sources/ai.ts";
import { hasFinnhub } from "../sources/finnhub.ts";
import { mapLimit } from "../sources/http.ts";
import { collect, type Story } from "./collect.ts";
import { classifyCompany, classifyWorld, type Tag } from "./tone.ts";
import { readTags, tagRequest, TAG_SYSTEM } from "./ai-tags.ts";
import { companyKnockOn } from "./impact.ts";
import { sampleNews } from "./sample.ts";

const MAX_HOLDINGS = 25;
const AI_REST = 5 * 60_000;
// After a failed call the AI is left alone for a while, so an outage does not slow down every visit.
let aiFailedAt = 0;

const AI_BATCH = 35;

/** Small batches side by side answer faster than one long one, and one failure costs less. */
async function aiTags(stories: Story[], refs: StockRef[]): Promise<Record<string, Tag>> {
  const batches: Story[][] = [];
  for (let i = 0; i < stories.length; i += AI_BATCH) batches.push(stories.slice(i, i + AI_BATCH));
  const answers = await mapLimit(batches, 4, (batch) => tagBatch(batch, refs));
  if (answers.every((a) => a === null)) throw new Error("No batch was answered.");
  return Object.assign({}, ...answers.filter((a) => a !== null));
}

async function tagBatch(stories: Story[], refs: StockRef[]): Promise<Record<string, Tag>> {
  const key = createHash("sha256")
    .update([...stories.map((s) => s.id), "|", ...refs.map((r) => r.symbol)].join(","))
    .digest("hex");
  return cached(["news-tags-v2", key], 3 * 3600, async () => {
    const answer = await askAI({
      system: TAG_SYSTEM,
      messages: [{ role: "user", text: tagRequest(stories, refs) }],
      json: true,
      timeoutMs: 40_000,
    });
    const tags = readTags(answer, stories);
    // Throwing keeps a useless answer out of the cache.
    if (Object.keys(tags).length === 0) throw new Error("No usable tags.");
    return tags;
  });
}

function keywordTag(s: Omit<Story, "theme">, refs: StockRef[]): Tag {
  const tag = classifyCompany(s.title);
  const ref = refs.find((r) => r.symbol === s.symbol);
  return { ...tag, knockOn: ref ? companyKnockOn(ref, refs, tag.tone) : null };
}

/** News for the holdings and the world over the last 24 hours or 7 days. Never throws. */
export async function getNews(ctx: PortfolioContext, days: 1 | 7): Promise<NewsDigest> {
  const now = Date.now();
  if (ctx.sample) return sampleNews(days, now);
  try {
    return await liveNews(ctx, days, now);
  } catch {
    return {
      source: "unavailable", days, taggedBy: "keywords", company: [], world: [],
      notes: ["The news could not be loaded. Try again soon."],
    };
  }
}

async function liveNews(ctx: PortfolioContext, days: 1 | 7, now: number): Promise<NewsDigest> {
  const notes: string[] = [];
  const worth = (i: number) => ctx.snapshot.positions[i]?.walletImpact.currentValue ?? 0;
  const ranked = ctx.refs
    .map((ref, i) => ({ ref, value: worth(i) }))
    .sort((a, b) => b.value - a.value)
    .map((r) => r.ref);
  const refs = ranked.slice(0, MAX_HOLDINGS);
  if (ranked.length > refs.length) {
    notes.push(`Showing news for your ${MAX_HOLDINGS} largest holdings out of ${ranked.length}.`);
  }

  const { company, world, failed, worldFailed } = await collect(refs, days, now);
  const stories = [...company, ...world];
  const nothingAnswered = failed.length === refs.length && worldFailed > 0 && world.length === 0;
  if (nothingAnswered) {
    notes.push("The news sources did not answer. Try again soon.");
  } else {
    if (failed.length > 0) notes.push(`News could not be loaded for: ${failed.join(", ")}.`);
    if (worldFailed > 0) notes.push("Some world news could not be loaded.");
  }
  if (!hasFinnhub() && refs.some((r) => r.finnhub && r.kind === "stock")) {
    notes.push("Using Google News only. Add a free FINNHUB_API_KEY in your hosting settings for fuller news on US shares.");
  }

  let tags: Record<string, Tag> = {};
  if (!hasAI()) {
    notes.push("Add a free GEMINI_API_KEY in your hosting settings to have AI judge each story instead of keywords.");
  } else if (stories.length > 0) {
    try {
      if (now - aiFailedAt < AI_REST) throw new Error("Resting.");
      tags = await aiTags(stories, refs);
      const missed = stories.filter((s) => !tags[s.id]).length;
      if (missed > 0) notes.push(`The AI skipped ${missed} of ${stories.length} stories, so those were judged by keywords.`);
    } catch {
      if (now - aiFailedAt >= AI_REST) aiFailedAt = Date.now();
      notes.push("The AI did not answer, so stories were judged by keywords for now.");
    }
  }

  const finish = ({ theme, ...s }: Story): NewsItem => ({
    ...s,
    ...(tags[s.id] ?? (theme ? classifyWorld(s.title, theme, refs) : keywordTag(s, refs))),
  });
  return {
    source: nothingAnswered ? "unavailable" : "live",
    days,
    taggedBy: Object.keys(tags).length > 0 ? "ai" : "keywords",
    company: company.map(finish),
    world: world.map(finish),
    notes,
  };
}
