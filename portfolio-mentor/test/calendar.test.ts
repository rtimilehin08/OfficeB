import { test } from "node:test";
import assert from "node:assert/strict";
import { explain } from "../lib/calendar/explain.ts";
import { comingUp, currenciesFor, fromEarnings, googleLink, merge, monthCells, parseMonth, parseWeek, rateMeetings, shiftMonth } from "../lib/calendar/parse.ts";
import { toStockRef } from "../lib/stocks.ts";

const usd = new Set(["USD", "GBP"]);
const row = (over: object = {}) => ({ title: "Core CPI m/m", country: "USD", date: "2027-01-13T08:30:00-05:00", impact: "High", forecast: "0.3%", previous: "0.2%", ...over });

test("the weekly file is checked, filtered and moved to UK time", () => {
  const out = parseWeek([row(), row({ impact: "Low" }), row({ country: "JPY" }), row({ date: "soon" }), null, row({ impact: "Holiday", title: "Bank Holiday", forecast: "" }), row({ date: "2027-07-01T20:30:00-04:00" })], usd);
  assert.deepEqual(out.map((e) => [e.date, e.time, e.kind]), [["2027-01-13", "13:30", "economy"], ["2027-01-13", null, "holiday"], ["2027-07-02", "01:30", "economy"]]);
  assert.deepEqual([out[0]!.forecast, out[1]!.forecast], ["0.3%", null]);
  assert.deepEqual(parseWeek({ error: 1 }, usd), []);
});

test("events are explained in plain words", () => {
  assert.match(explain("Unemployment Claims").what, /signed up/);
  assert.match(explain("Core PCE Price Index m/m").what, /inflation/);
  assert.match(explain("ISM Manufacturing PMI").what, /survey/);
  assert.match(explain("Prelim GDP Price Index q/q").what, /inflation|prices/);
  assert.match(explain("Something new").effect, /experts expect/);
});

test("a rate decision in the weekly file replaces the built-in one", () => {
  const week = parseWeek([row({ title: "Federal Funds Rate", date: "2027-01-27T14:00:00-05:00" })], usd);
  const all = merge(week, rateMeetings(usd), []);
  assert.deepEqual(all.filter((e) => e.date === "2027-01-27").map((e) => e.time), ["19:00"]);
  assert.equal(rateMeetings(new Set(["EUR"])).length, 0);
  assert.equal(comingUp(all, "2027-01-20", 14).length, 1);
});

test("months, links and currencies", () => {
  assert.equal(parseMonth("2027-13", "2026-12-29"), "2026-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  const cells = monthCells("2027-02", rateMeetings(usd));
  assert.equal(cells.length, 28); // 1 February 2027 is a Monday
  assert.equal(cells[3]!.events[0]!.title, "Bank of England interest rate decision");
  assert.equal(monthCells("2027-01", []).filter((c) => c === null).length, 4);
  const [e] = fromEarnings([{ symbol: "MSFT", name: "Microsoft", date: "2027-01-31", time: null, epsEstimate: 3, epsActual: null, revenueEstimate: null, revenueActual: null }]);
  assert.match(googleLink(e!), /dates=20270131%2F20270201/);
  assert.ok(currenciesFor([toStockRef("SAPd_EQ", "SAP")]).has("EUR"));
});
