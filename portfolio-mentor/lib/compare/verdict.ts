import type { Fundamentals } from "../contracts.ts";

export type Winner = "a" | "b" | "tie" | "unknown";

export interface Measure {
  key: "value" | "growth" | "margin" | "debt" | "dividend" | "analysts";
  label: string;
  /** What the measure tells you, in one line. */
  meaning: string;
  a: string;
  b: string;
  winner: Winner;
  /** Why it was judged this way, when that is not obvious. */
  note: string | null;
}

export interface Comparison {
  measures: Measure[];
  overall: Winner;
  /** Plain sentences, in reading order. */
  summary: string[];
}

export interface Alternative {
  symbol: string;
  name: string;
  reasons: string[];
}

const NO_DATA = "No data";
const pct = (n: number | null) => (n === null ? NO_DATA : `${n.toFixed(1)}%`);
const times = (n: number) => `${n.toFixed(n < 10 ? 1 : 0)}x`;
const usable = (n: number | null): n is number => n !== null && n > 0;
const madeLoss = (f: Fundamentals) => (f.netMargin !== null && f.netMargin < 0) || (f.pe !== null && f.pe < 0);
const hasPe = (f: Fundamentals) => usable(f.pe) && !madeLoss(f);

/** The higher (or lower) number wins unless the two are within `close` of each other. */
function judge(a: number | null, b: number | null, close: number, better: "higher" | "lower"): Winner {
  if (a === null || b === null) return "unknown";
  if (Math.abs(a - b) <= close) return "tie";
  return a > b === (better === "higher") ? "a" : "b";
}

/** Price against profit when both make one, otherwise price against sales. */
function valuation(a: Fundamentals, b: Fundamentals): { of: "profit" | "sales"; a: number; b: number } | null {
  if (hasPe(a) && hasPe(b)) return { of: "profit", a: a.pe!, b: b.pe! };
  if (usable(a.priceToSales) && usable(b.priceToSales)) return { of: "sales", a: a.priceToSales, b: b.priceToSales };
  return null;
}

function valueMeasure(a: Fundamentals, b: Fundamentals): Measure {
  const v = valuation(a, b);
  const losers = [a, b].filter(madeLoss).map((f) => f.symbol);
  const own = (f: Fundamentals) =>
    hasPe(f) ? `${times(f.pe!)} profit` : usable(f.priceToSales) ? `${times(f.priceToSales)} sales` : NO_DATA;
  return {
    key: "value",
    label: "Value for money",
    meaning: "How much you pay for each 1 of yearly profit or sales. Lower is cheaper.",
    a: v ? `${times(v.a)} ${v.of}` : own(a),
    b: v ? `${times(v.b)} ${v.of}` : own(b),
    winner: v ? judge(v.a, v.b, Math.max(v.a, v.b) * 0.1, "lower") : "unknown",
    note: losers.length > 0
      ? `${losers.join(" and ")} made a loss, so price against profit does not work.${v ? " We used sales instead." : ""}`
      : v?.of === "sales" ? "Profit figures are missing for one of them, so we used sales."
      : !v && own(a) !== NO_DATA && own(b) !== NO_DATA ? "One is price against profit and the other is price against sales, so they can't be compared."
      : null,
  };
}

function growthMeasure(a: Fundamentals, b: Fundamentals): Measure {
  const useSales = (a.revenueGrowth !== null && b.revenueGrowth !== null) || a.epsGrowth === null || b.epsGrowth === null;
  const x = useSales ? a.revenueGrowth : a.epsGrowth;
  const y = useSales ? b.revenueGrowth : b.epsGrowth;
  return {
    key: "growth",
    label: useSales ? "Sales growth" : "Profit growth",
    meaning: `How much yearly ${useSales ? "sales" : "profit per share"} changed from the year before. Higher is better.`,
    a: pct(x), b: pct(y), winner: judge(x, y, 2, "higher"), note: null,
  };
}

function debtMeasure(a: Fundamentals, b: Fundamentals): Measure {
  const finance = [a, b].some((f) => /bank|financ|insur/i.test(f.sector ?? ""));
  const negative = [a, b].filter((f) => f.debtToEquity !== null && f.debtToEquity < 0).map((f) => f.symbol);
  const show = (n: number | null) => (n === null ? NO_DATA : n < 0 ? "Not meaningful" : `${n.toFixed(2)}x`);
  return {
    key: "debt",
    label: "Debt",
    meaning: "Money borrowed compared with what the owners have in the business. Lower is safer.",
    a: show(a.debtToEquity), b: show(b.debtToEquity),
    winner: finance || negative.length > 0 ? "unknown" : judge(a.debtToEquity, b.debtToEquity, 0.1, "lower"),
    note: finance
      ? "Banks and insurers borrow as part of their business, so we don't judge this one."
      : negative.length > 0 ? `${negative.join(" and ")} owes more than it owns on paper. That is worth a closer look.` : null,
  };
}

function dividendMeasure(a: Fundamentals, b: Fundamentals): Measure {
  // The feed leaves the figure out for companies that pay nothing.
  const none = a.dividendYield === null && b.dividendYield === null;
  const show = (n: number | null) => (n === null ? "None listed" : pct(n));
  const winner = none ? "unknown" : judge(a.dividendYield ?? 0, b.dividendYield ?? 0, 0.25, "higher");
  return {
    key: "dividend",
    label: "Dividend",
    meaning: "Cash paid to shareholders each year, as a share of the price. Higher means more income.",
    a: show(a.dividendYield), b: show(b.dividendYield), winner,
    note: Math.max(a.dividendYield ?? 0, b.dividendYield ?? 0) > 8
      ? "A very high dividend can be a warning that a cut is expected." : null,
  };
}

function analystMeasure(a: Fundamentals, b: Fundamentals): Measure {
  const total = (f: Fundamentals) => (f.analysts ? f.analysts.buy + f.analysts.hold + f.analysts.sell : 0);
  const share = (f: Fundamentals) => (total(f) > 0 ? (f.analysts!.buy / total(f)) * 100 : null);
  const show = (f: Fundamentals) => (total(f) > 0 ? `${f.analysts!.buy} of ${total(f)} say buy` : NO_DATA);
  return {
    key: "analysts",
    label: "Analyst view",
    meaning: "How many professional analysts rate it a buy. They are often wrong and lean positive.",
    a: show(a), b: show(b), winner: judge(share(a), share(b), 5, "higher"), note: null,
  };
}

export function compareStocks(a: Fundamentals, b: Fundamentals): Comparison {
  const measures: Measure[] = [
    valueMeasure(a, b),
    growthMeasure(a, b),
    {
      key: "margin",
      label: "Profit margin",
      meaning: "Profit kept from every 100 of sales. Higher is better.",
      a: pct(a.netMargin), b: pct(b.netMargin), winner: judge(a.netMargin, b.netMargin, 2, "higher"), note: null,
    },
    debtMeasure(a, b),
    dividendMeasure(a, b),
    analystMeasure(a, b),
  ];
  return { measures, ...summarise(a, b, measures) };
}

function list(words: string[]): string {
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

function summarise(a: Fundamentals, b: Fundamentals, measures: Measure[]): Pick<Comparison, "overall" | "summary"> {
  const won = (w: Winner) => measures.filter((m) => m.winner === w).map((m) => m.label.toLowerCase());
  const [forA, forB, unknown] = [won("a"), won("b"), won("unknown")];
  const judged = measures.length - unknown.length;
  const summary: string[] = [];
  let overall: Winner;

  if (judged < 3) {
    overall = "unknown";
    summary.push("There are too few figures for a fair overall view.");
  } else if (Math.abs(forA.length - forB.length) < 2) {
    overall = "tie";
    summary.push(`Too close to call: ${a.name} and ${b.name} are about even on these measures.`);
  } else {
    overall = forA.length > forB.length ? "a" : "b";
    const lead = overall === "a" ? a : b;
    summary.push(`${lead.name} looks stronger overall, ahead on ${Math.max(forA.length, forB.length)} of the ${judged} measures we could judge.`);
  }
  if (forA.length > 0) summary.push(`In favour of ${a.symbol}: ${list(forA)}.`);
  if (forB.length > 0) summary.push(`In favour of ${b.symbol}: ${list(forB)}.`);
  for (const f of [a, b]) if (madeLoss(f)) summary.push(`${f.name} is losing money at the moment, which adds risk.`);
  if (a.sector && b.sector && a.sector !== b.sector) {
    summary.push(`They are in different industries (${a.sector} and ${b.sector}), so gaps in price and margin can be normal.`);
  }
  if (unknown.length > 0) summary.push(`Not judged: ${list(unknown)}.`);
  summary.push("These are past figures. Neither share is certain to rise, and either could fall.");
  return { overall, summary };
}

/** Points of growth or margin a rival can trail by before we call it clearly worse. */
const CLEARLY_WORSE = 5;

/** Rivals at least 10% cheaper whose growth or margin holds up. Every pick also says what is worse. */
export function pickAlternatives(base: Fundamentals, rivals: Fundamentals[]): Alternative[] {
  const picks: { score: number; pick: Alternative }[] = [];
  for (const r of rivals) {
    if (r.symbol === base.symbol || (madeLoss(r) && !madeLoss(base))) continue;
    const v = valuation(base, r);
    if (!v || v.b > v.a * 0.9) continue;

    const checks = [
      { label: "Sales growth", base: base.revenueGrowth, rival: r.revenueGrowth },
      { label: "Profit margin", base: base.netMargin, rival: r.netMargin },
    ].flatMap((c) => (c.base === null || c.rival === null ? [] : [{ label: c.label, base: c.base, rival: c.rival }]));
    const holdsUp = checks.filter((c) => c.rival >= c.base - CLEARLY_WORSE);
    if (holdsUp.length === 0) continue;

    const reasons = [`Cheaper: costs ${times(v.b)} yearly ${v.of}, against ${times(v.a)} for ${base.symbol}.`];
    for (const c of checks) {
      const word = c.rival > c.base ? "is higher" : c.rival >= c.base - 2 ? "is similar" : c.rival >= c.base - CLEARLY_WORSE ? "is a little lower" : "is clearly lower";
      reasons.push(`${word === "is clearly lower" ? "Downside: " : ""}${c.label} ${word}: ${pct(c.rival)} against ${pct(c.base)}.`);
    }
    if (madeLoss(r)) reasons.push("Downside: it is losing money at the moment.");
    picks.push({ score: holdsUp.length + (1 - v.b / v.a), pick: { symbol: r.symbol, name: r.name, reasons } });
  }
  return picks.sort((x, y) => y.score - x.score).slice(0, 3).map((p) => p.pick);
}
