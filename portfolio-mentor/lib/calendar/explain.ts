export interface Explained {
  /** What the number or event is. */
  what: string;
  /** How it could move the owner's shares. */
  effect: string;
}

const HIGHER_BAD = "Higher than expected could push shares down, because interest rates may stay high. Lower could lift them.";
const HIGHER_GOOD = "Higher than expected is usually good for shares. Lower can worry investors.";

// First match wins, so the specific names come before the general ones.
const RULES: [RegExp, string, string][] = [
  [/fomc meeting minutes|mpc.*minutes|meeting minutes|meeting accounts|summary of opinions/i, "Notes from the last interest rate meeting.", "Hints of rate cuts tend to lift shares. Hints of rises tend to pull them down."],
  [/federal funds rate|official bank rate|main refinancing|fomc statement|monetary policy (statement|summary|report)|economic projections|policy rate|rate decision|cash rate|votes/i, "The central bank says what it will do with interest rates.", "A cut usually helps shares. A rise, or talk of one, usually hurts them, fast-growing companies most."],
  [/non-farm employment|adp|payroll|employment change/i, "How many jobs were added in the month.", "Strong jobs growth shows a healthy economy, but it can also keep interest rates high, so shares can go either way."],
  [/unemployment claims|claimant count|jobless/i, "How many people newly signed up for unemployment support.", "A jump can worry investors about the economy. A small number is a good sign."],
  [/unemployment rate/i, "The share of people who want a job and can't find one.", "A rise can worry investors, though it also makes interest rate cuts more likely."],
  [/job openings|jolts/i, "How many jobs companies are trying to fill.", HIGHER_GOOD],
  [/average (hourly )?earnings/i, "How fast pay is rising.", HIGHER_BAD],
  [/cpi|pce price|inflation|ppi|price index|prices paid/i, "How fast prices are rising (inflation).", HIGHER_BAD],
  [/gdp/i, "How much the whole economy grew.", HIGHER_GOOD],
  [/pmi|manufacturing index|business climate/i, "A survey of company managers. For most of these, above 50 means business is growing.", HIGHER_GOOD],
  [/retail sales|consumer spending|personal spending/i, "How much people spent in shops and online.", `${HIGHER_GOOD} It matters most for shops, car makers and travel companies.`],
  [/consumer (confidence|sentiment)/i, "How confident people feel about their money.", HIGHER_GOOD],
  [/crude oil inventories|opec/i, "News on how much oil is available.", "Less oil than expected pushes fuel prices up. That helps oil companies and hurts airlines."],
  [/durable goods|industrial production|factory orders/i, "How much factories are making or being asked to make.", HIGHER_GOOD],
  [/home sales|housing|building permits|mortgage/i, "How the housing market is doing.", `${HIGHER_GOOD} It matters most for house builders and banks.`],
  [/bond auction/i, "The government borrows money from investors.", "Weak demand can push interest rates up, which weighs on shares."],
  [/speaks|testif|press conference|hearing/i, "A speech or questions with someone whose words can move markets.", "Hints about interest rates or trade can move prices quickly."],
];

export function explain(title: string): Explained {
  const rule = RULES.find(([re]) => re.test(title));
  return rule
    ? { what: rule[1], effect: rule[2] }
    : { what: "A report on how the economy is doing.", effect: "A result far from what experts expect can move prices for a few hours." };
}
