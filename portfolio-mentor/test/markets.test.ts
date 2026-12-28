import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateFearGreed, parseCnn, ratingFor, sectorStory, sortByMonth } from "../lib/markets/mood.ts";
import { getMarkets } from "../lib/markets/index.ts";
import type { Trend } from "../lib/contracts.ts";

const sector = (name: string, month: number | null): Trend => ({
  symbol: name, name, price: 1, day: 0, week: 0, month, points: [],
});

test("CNN answer is read, and nonsense is refused", () => {
  const fear_and_greed = { score: 24.6, rating: "Extreme Fear", previous_1_week: 40.2, previous_1_month: null };
  assert.deepEqual(parseCnn({ fear_and_greed }), {
    score: 25, rating: "extreme fear", weekAgo: 40, monthAgo: null, from: "cnn",
  });
  assert.equal(parseCnn({ fear_and_greed: { score: 80, rating: "<b>" } })?.rating, "extreme greed");
  for (const bad of [null, {}, "x", { fear_and_greed: { score: "50" } }, { fear_and_greed: { score: 400 } }]) {
    assert.equal(parseCnn(bad), null);
  }
});

test("rating bands", () => {
  assert.deepEqual([0, 25, 45, 55, 75, 100].map(ratingFor), [
    "extreme fear", "fear", "neutral", "greed", "extreme greed", "extreme greed",
  ]);
});

test("estimate follows VIX and the S&P 500 average", () => {
  const flat = new Array(200).fill(100);
  assert.deepEqual(estimateFearGreed(new Array(60).fill(20), flat), {
    score: 50, rating: "neutral", weekAgo: 50, monthAgo: 50, from: "estimate",
  });
  assert.equal(estimateFearGreed([45], [...flat, 50])?.score, 0);
  assert.equal(estimateFearGreed([9], [...flat, 150])?.score, 100);
  assert.equal(estimateFearGreed([20], flat.slice(0, 100)), null);
  assert.equal(estimateFearGreed([], flat), null);
});

test("sector story matches the direction of the moves", () => {
  const story = (...m: (number | null)[]) => sectorStory(sortByMonth(m.map((v, i) => sector("ABCDE"[i]!, v))));
  assert.match(story(5, -4, 3, -1, null)!, /into A plus C, and out of B plus D/);
  assert.match(story(5, 4, 3, 1)!, /No sector has fallen/);
  assert.match(story(-5, -4, -3, -1)!, /No sector has risen/);
  assert.match(story(-5, 4, -3, -1)!, /into B, and out of A plus C/);
  assert.equal(story(1, 2), null);
});

test("sample markets are complete and make no calls", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("no network in sample mode"));
  const m = await getMarkets(true);
  assert.deepEqual([m.source, m.indexes.length, m.sectors.length], ["sample", 8, 11]);
  assert.ok(m.indexes.every((i) => Math.abs(i.points.at(-1)! - i.price!) < 1e-6));
  assert.deepEqual(await getMarkets(true), m);
});

test("live markets survive every source failing, and fall back to the estimate without CNN", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response("no", { status: 500 }));
  const down = await getMarkets(false);
  assert.deepEqual([down.source, down.fearGreed, down.indexes.length], ["unavailable", null, 0]);
  assert.equal(down.notes.length, 2);

  mock.mock.mockImplementation(async (url: unknown) => {
    if (String(url).includes("cnn.io")) return new Response("I'm a teapot", { status: 418 });
    const close = new Array(200).fill(20);
    return Response.json({ chart: { result: [{ meta: {}, indicators: { quote: [{ close }] } }] } });
  });
  const live = await getMarkets(false);
  assert.deepEqual([live.source, live.fearGreed?.from, live.indexes.length, live.sectors.length], ["live", "estimate", 8, 11]);
});
