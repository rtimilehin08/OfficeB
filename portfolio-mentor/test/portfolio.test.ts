import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTicker, formatMoney, formatPercent, formatSigned, toHoldings } from "../lib/portfolio.ts";
import { samplePositions } from "../lib/sample-data.ts";

test("cleanTicker strips Trading 212 suffixes", () => {
  assert.equal(cleanTicker("AAPL_US_EQ"), "AAPL");
  assert.equal(cleanTicker("VUSAl_EQ"), "VUSA");
  assert.equal(cleanTicker("RRl_EQ"), "RR");
});

test("toHoldings computes PnL percent and weights, sorted by value", () => {
  const h = toHoldings(samplePositions);
  assert.equal(h.length, samplePositions.length);
  for (let i = 1; i < h.length; i++) assert.ok(h[i - 1].value >= h[i].value);
  const weight = h.reduce((s, x) => s + x.weightPercent, 0);
  assert.ok(Math.abs(weight - 100) < 1e-9);
  const tsla = h.find((x) => x.symbol === "TSLA")!;
  assert.ok(tsla.pnl < 0);
  assert.ok(Math.abs(tsla.pnlPercent - ((807.1 - 980) / 980) * 100) < 1e-9);
});

test("toHoldings handles an empty portfolio", () => {
  assert.deepEqual(toHoldings([]), []);
});

test("formatting", () => {
  assert.equal(formatMoney(1234.5, "GBP"), "£1,234.50");
  assert.equal(formatMoney(1088, "GBX"), "1,088p");
  assert.equal(formatSigned(-12.5, "GBP"), "−£12.50");
  assert.equal(formatPercent(3.456), "+3.46%");
});
