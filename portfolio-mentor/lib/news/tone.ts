import type { Tone } from "../contracts.ts";
import type { StockRef } from "../stocks.ts";

export interface Tag {
  tone: Tone;
  reason: string;
  knockOn: string | null;
}

/** What each kind of world news tends to lead to next. */
const NEXT: Record<Theme, Record<"bullish" | "bearish", string>> = {
  rates: {
    bullish: "Cheaper borrowing tends to help fast-growing companies and house builders most. Banks can earn a little less.",
    bearish: "Dearer borrowing tends to hurt fast-growing companies and house builders most. Banks can earn a little more.",
  },
  tariffs: {
    bullish: "Lower costs can feed through to cheaper goods, slower price rises and steadier shares worldwide.",
    bearish: "Companies often pass the tax on, so prices rise, and other countries can hit back with their own tariffs.",
  },
  inflation: {
    bullish: "Central banks then have more room to cut interest rates, which could lift shares and bonds.",
    bearish: "Central banks may then keep interest rates high for longer, which could weigh on fast-growing shares.",
  },
  conflict: {
    bullish: "Cheaper fuel can slow price rises. Airlines tend to gain, while oil companies earn less.",
    bearish: "Dearer fuel can push up prices everywhere. Airlines tend to suffer, while oil companies earn more.",
  },
};

export type Theme = "rates" | "tariffs" | "inflation" | "conflict";

export const WORLD_QUERIES: { theme: Theme; query: string }[] = [
  { theme: "rates", query: 'interest rates (Fed OR "Bank of England")' },
  { theme: "tariffs", query: "trade tariffs economy" },
  { theme: "inflation", query: "inflation economy" },
  { theme: "conflict", query: "oil price war" },
];

const GAP = "(?:[\\w'’-]+ ){0,3}";
const OUTLOOK = "(?:forecasts?|guidance|outlook|dividends?|(?:price )?targets?|estimates)";
const FALL = "(?:falls?|fell|falling|drops?|dropped|declines?|declined)";

// Checked in order, and matched words are removed, so "losses narrow" is not also read as "losses".
const COMPANY_RULES: [Tone | null, string][] = [
  [null, `cuts? (?:jobs|costs|staff)`],
  ["bullish", `(?:costs?|debts?|losses) ${FALL}|loss(?:es)? narrow(?:s|ed)?`],
  ["bearish", `(?:fails?|failed) to (?:beat|impress|meet)|(?:falls?|fell) short|(?:costs?|debts?|losses) (?:rises?|rose|jumps?|widen(?:s|ed)?)`],
  ["bearish", `(?:cut|cuts|cutting|lowers|lowered|slash(?:es|ed)|trims|trimmed|suspends|suspended|scraps) ${GAP}${OUTLOOK}|${OUTLOOK} (?:is |was )?(?:cut|lowered|slashed)`],
  ["bullish", `(?:raises|raised|lifts|lifted|hikes|hiked|boosts|boosted|increases) ${GAP}${OUTLOOK}|${OUTLOOK} (?:is |was )?(?:raised|lifted|hiked)`],
  ["bearish", `profit warnings?|downgrades?|downgraded|misses|missed|warns|warned|lawsuits?|sued|sues|probes?|investigations?|recalls?|recalled|fined|underperforms?`],
  ["bearish", `falls?|fell|falling|drops?|dropped|plunges?|plunged|slumps?|slumped|tumbles?|tumbled|sinks|sank|slides?|slid|declines?|declined|weak|weaker|losses`],
  ["bullish", `upgrades?|upgraded|beats|beat (?:expectations|estimates|forecasts)|tops (?:expectations|estimates|forecasts)|outperforms?|buybacks?|wins|record (?:high|profits?|sales|revenues?|earnings|orders)`],
  ["bullish", `surges?|surged|soars?|soared|jumps?|jumped|rises?|rose|rising|gains|gained|rall(?:y|ies|ied)|climbs?|climbed|strong|stronger`],
];

/** Reads the headline only, by looking for words that usually go with good or bad news. */
export function classifyCompany(title: string): Omit<Tag, "knockOn"> {
  let rest = title.replace(/\s+/g, " ");
  const found: Record<"bullish" | "bearish", string[]> = { bullish: [], bearish: [] };
  for (const [tone, words] of COMPANY_RULES) {
    rest = rest.replace(new RegExp(`(?<![\\w-])(?:${words})(?![\\w-])`, "gi"), (hit) => {
      if (tone === "bullish" || tone === "bearish") found[tone].push(hit.toLowerCase());
      return "|"; // Not a space, so words on either side never join into a new phrase.
    });
  }
  const good = found.bullish[0];
  const bad = found.bearish[0];
  if (good && bad) return { tone: "neutral", reason: `Mixed: the headline has a good sign ("${good}") and a bad sign ("${bad}").` };
  if (good) return { tone: "bullish", reason: `The headline says "${good}", which is usually good for the share price.` };
  if (bad) return { tone: "bearish", reason: `The headline says "${bad}", which is usually bad for the share price.` };
  return { tone: "neutral", reason: "No clear good or bad words in the headline. Open the story to judge for yourself." };
}

interface ThemeRule {
  about: RegExp;
  good: RegExp;
  bad: RegExp;
  explain: Record<Tone, string>;
}

const UP = "(?:rises?|rose|rising|jumps?|jumped|surges?|surged|climbs?|climbed|soars?|soared|accelerates?|higher|spikes?)";
const DOWN = "(?:falls?|fell|falling|drops?|dropped|cools?|cooled|cooling|eases?|eased|easing|slows?|slowed|lower|slides?|slid|tumbles?)";
const re = (s: string) => new RegExp(`\\b(?:${s})\\b`, "i");

// The most specific topics come first: "Oil jumps, raising inflation fears" is about oil.
const THEMES: [Theme, ThemeRule][] = [
  ["conflict", {
    about: re("oil|crude|brent|opec|wars?|ceasefire|missiles?|invasion|sanctions"),
    good: re(`ceasefire|truce|peace (?:deal|talks|plan)|(?:oil|crude|brent)(?: prices?)? ${DOWN}`),
    bad: re(`attacks?|attacked|escalat\\w+|invasion|missiles?|(?:oil|crude|brent)(?: prices?)? ${UP}`),
    explain: {
      bullish: "Calmer conflict or cheaper oil lowers fuel and transport costs, which usually helps companies and shoppers.",
      bearish: "Conflict or dearer oil pushes up fuel and transport costs and makes investors nervous, which can pull shares down.",
      neutral: "War and oil prices matter because they change fuel and transport costs for almost every company.",
    },
  }],
  ["tariffs", {
    about: re("tariffs?|trade (?:war|deal|talks)"),
    good: re("trade deal|(?:cuts?|pauses?|paused|lowers?|scraps?|delays?|delayed|suspends?|removes?) (?:[\\w'’-]+ ){0,3}tariffs?|tariffs? (?:cut|paused|delayed|scrapped|suspended|removed)"),
    bad: re("trade war|(?:new|higher|raises?|imposes?|threatens?|hikes?|announces?) (?:[\\w'’-]+ ){0,3}tariffs?|tariffs? (?:hit|hurt|threats?|hikes?|raised|rise)"),
    explain: {
      bullish: "Tariffs are taxes on imported goods. Fewer of them means lower costs for companies that trade abroad.",
      bearish: "Tariffs are taxes on imported goods. They raise costs for companies that trade abroad and can cut their profits.",
      neutral: "Tariffs are taxes on imported goods. Changes to them can raise or lower costs for companies that trade abroad.",
    },
  }],
  ["inflation", {
    about: re("inflation|cpi|cost of living"),
    good: re(`(?:inflation|cpi)(?: rate)? (?:unexpectedly )?${DOWN}|(?:lower|cooling|slowing|easing) inflation`),
    bad: re(`(?:inflation|cpi)(?: rate)? (?:unexpectedly )?${UP}|(?:higher|rising|hotter) inflation`),
    explain: {
      bullish: "Inflation is how fast prices rise. When it slows, interest rates can come down, which usually helps shares.",
      bearish: "Inflation is how fast prices rise. When it speeds up, interest rates may stay high, which often weighs on shares.",
      neutral: "Inflation is how fast prices rise. It matters because it steers interest rates and what shoppers can spend.",
    },
  }],
  ["rates", {
    about: re("rates?|fed|federal reserve|bank of england|ecb"),
    good: re(`rate cuts?|(?:cuts?|lowers?|lowered|cutting) (?:(?:interest|base|key|benchmark) )?rates?|(?:interest|base|mortgage) rates? (?:cut|${DOWN})`),
    bad: re(`rate (?:hikes?|rises?|increases?)|(?:raises?|raised|hikes?|hiked) (?:(?:interest|base|key|benchmark) )?rates?|(?:interest|base|mortgage) rates? ${UP}`),
    explain: {
      bullish: "Lower interest rates make borrowing cheaper for companies and people, which usually helps shares.",
      bearish: "Higher interest rates make borrowing dearer and savings more tempting, which often weighs on shares.",
      neutral: "Interest rates set the cost of borrowing. Lower rates usually help shares and higher rates usually hold them back.",
    },
  }],
];

const DOUBT = /\b(?:no|not|never|unlikely|rules? out|ruled out|fades?|fading|dashed|doubts?|despite|collapses?|breaks? down|fails?|if|could|may|might)\b|n['’]t\b|\?/i;

/** refs must be sorted with the largest holding first. */
export function classifyWorld(title: string, fallback: Theme, refs: StockRef[]): Tag {
  const [theme, rule] = THEMES.find(([, r]) => r.about.test(title)) ?? THEMES.find(([t]) => t === fallback)!;
  const good = rule.good.test(title);
  const bad = rule.bad.test(title);
  const tone: Tone = good === bad || DOUBT.test(title) ? "neutral" : good ? "bullish" : "bearish";
  return { tone, reason: [rule.explain[tone], linkToHoldings(title, refs)].filter(Boolean).join(" "), knockOn: tone === "neutral" ? null : NEXT[theme][tone] };
}

function linkToHoldings(title: string, refs: StockRef[]): string {
  const market = /\b(?:Bank of England|BoE|UK|Britain|British)\b/.test(title)
    ? "UK"
    : /\b(?:Fed|Federal Reserve|US|U\.S\.|America|American|Trump)(?!\w)/.test(title)
      ? "US"
      : null;
  // Funds are left out here: a London-listed fund often holds companies from elsewhere.
  const local = refs.filter((r) => r.market === market && r.kind === "stock").slice(0, 3);
  if (local.length > 0) return `Closest to your ${market}-listed shares: ${local.map((r) => r.symbol).join(", ")}.`;
  if (refs.length === 0) return "";
  return `It can move most investments, including your largest: ${refs.slice(0, 3).map((r) => r.symbol).join(", ")}.`;
}
