import { test } from "node:test";
import assert from "node:assert/strict";
import { toStockRef } from "../lib/stocks.ts";
import { calendarToken, isCronAuthorized, isSameOrigin } from "../lib/auth.ts";
import { withRateLimitRetry } from "../lib/sources/finnhub.ts";
import { mapLimit, safeUrl, SourceError } from "../lib/sources/http.ts";
import { changeOver, parseChart } from "../lib/sources/yahoo.ts";
import { parseAIJson } from "../lib/sources/ai.ts";

test("Trading 212 tickers map to data-source symbols", () => {
  assert.deepEqual(toStockRef("AAPL_US_EQ", "Apple"), {
    symbol: "AAPL", name: "Apple", market: "US", kind: "stock", yahoo: "AAPL", finnhub: "AAPL",
  });
  assert.equal(toStockRef("BRK_B_US_EQ", "Berkshire").yahoo, "BRK-B");
  const vusa = toStockRef("VUSAl_EQ", "Vanguard S&P 500 UCITS ETF");
  assert.deepEqual([vusa.yahoo, vusa.finnhub, vusa.kind, vusa.market], ["VUSA.L", null, "fund", "UK"]);
  assert.equal(toStockRef("CSP1l_EQ", "S&P 500 (Acc)").kind, "fund");
  assert.equal(toStockRef("XYZq_EQ", "Unknown").yahoo, null);
});

test("scheduled jobs need the exact secret", () => {
  assert.equal(isCronAuthorized("Bearer abc", "abc"), true);
  assert.equal(isCronAuthorized("Bearer ", ""), false);
  assert.equal(isCronAuthorized("Bearer undefined", undefined), false);
  assert.equal(isCronAuthorized(null, "abc"), false);
});

test("calendar token depends on the password", async () => {
  assert.equal(await calendarToken("a"), await calendarToken("a"));
  assert.notEqual(await calendarToken("a"), await calendarToken("b"));
});

test("only this site can start actions", () => {
  assert.equal(isSameOrigin(new Headers({ "sec-fetch-site": "same-origin" })), true);
  assert.equal(isSameOrigin(new Headers({ "sec-fetch-site": "cross-site" })), false);
  assert.equal(isSameOrigin(new Headers({ origin: "https://a.com", host: "a.com" })), true);
  assert.equal(isSameOrigin(new Headers({ origin: "https://evil.com", host: "a.com" })), false);
  assert.equal(isSameOrigin(new Headers({ host: "a.com" })), false);
});

test("links from feeds must be web addresses", () => {
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("https://a.com/x"), "https://a.com/x");
});

test("one failed item does not sink the rest", async () => {
  const out = await mapLimit([1, 2, 3], 2, async (n) => {
    if (n === 2) throw new Error("no");
    return n * 10;
  });
  assert.deepEqual(out, [10, null, 30]);
});

test("price charts skip gaps and measure change", () => {
  const h = parseChart({
    chart: { result: [{ meta: { regularMarketPrice: 110, currency: "USD" }, indicators: { quote: [{ close: [100, null, 110] }] } }] },
  });
  assert.deepEqual(h.closes, [100, 110]);
  assert.equal(changeOver(h.closes, 1), 10);
  assert.equal(changeOver(h.closes, 5), null);
  assert.throws(() => parseChart({ chart: { result: null } }));
});

test("AI JSON survives a code fence and rejects prose", () => {
  assert.deepEqual(parseAIJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(parseAIJson("sorry"), null);
});

test("a used-up free limit is retried, other failures are not", async () => {
  let calls = 0;
  const value = await withRateLimitRetry(async () => {
    if (++calls < 3) throw new SourceError("Finnhub", 429);
    return "ok";
  }, 0);
  assert.deepEqual([value, calls], ["ok", 3]);
  calls = 0;
  await assert.rejects(withRateLimitRetry(async () => {
    calls++;
    throw new SourceError("Finnhub", 403);
  }, 0));
  assert.equal(calls, 1);
});
