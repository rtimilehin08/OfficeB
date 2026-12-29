import type { Action, Suggestion } from "../contracts.ts";
import { formatMoney, type Holding } from "../portfolio.ts";
import type { StockRef } from "../stocks.ts";
import { RULES } from "./rules.ts";

export const MONTHLY_COOKIE = "monthly";
export const DEFAULT_MONTHLY = 100;
const MAX_MONTHLY = 100_000;
/** The smallest order Trading 212 takes, in the account's currency. */
const MIN_ORDER = 1;
const SELL_KEEPS = 0.75;
const BUY_GROWS = 1.25;

export interface PlanRow {
  /** Null for a broad fund the owner does not hold yet. */
  symbol: string | null;
  name: string;
  action: Action;
  /** Percent of the invested money now, and what to aim for. */
  now: number;
  target: number;
  /** How much of this month's money goes here. */
  invest: number;
  why: string;
}

export interface Plan {
  monthly: number;
  rows: PlanRow[];
}

export function readMonthly(value: unknown): number {
  const n = typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n >= MIN_ORDER && n <= MAX_MONTHLY ? Math.round(n * 100) / 100 : DEFAULT_MONTHLY;
}

/**
 * Targets start from what is held now. Sell-rated holdings shrink by a quarter, Buy-rated ones grow by
 * a quarter, and one company never goes above LARGE_WEIGHT. Any share left over goes to the funds.
 * Then this month's money is split by how far each holding is below its target.
 */
export function buildPlan(holdings: Holding[], refs: StockRef[], suggestions: Suggestion[], monthly: number): Plan {
  const total = holdings.reduce((s, h) => s + h.value, 0);
  if (total <= 0) return { monthly, rows: [] };
  const kinds = new Map(refs.map((r) => [r.name, r.kind]));
  const symbols = new Map(refs.map((r) => [r.name, r.symbol]));
  const actions = new Map(suggestions.map((s) => [s.name, s.action]));

  const rows = holdings.map((h) => {
    const fund = kinds.get(h.name) === "fund";
    const action = actions.get(h.name) ?? "hold";
    const now = (h.value / total) * 100;
    const wanted = now * (action === "sell" ? SELL_KEEPS : action === "buy" ? BUY_GROWS : 1);
    const target = fund ? wanted : Math.min(wanted, RULES.LARGE_WEIGHT);
    return { symbol: (symbols.get(h.name) ?? h.symbol) as string | null, name: h.name, action, fund, now, target, value: h.value, invest: 0, capped: !fund && wanted > RULES.LARGE_WEIGHT };
  });

  const spare = 100 - rows.reduce((s, r) => s + r.target, 0);
  const funds = rows.filter((r) => r.fund && r.action !== "sell");
  if (spare > 0.01) {
    if (funds.length > 0) for (const f of funds) f.target += spare / funds.length;
    else rows.push({ symbol: null, name: "A broad fund, such as one that tracks the whole world", action: "buy", fund: true, now: 0, target: spare, value: 0, invest: 0, capped: false });
  } else if (spare < -0.01) {
    // Make room for the Buy growth: holds give up at most half their share, then the growth itself shrinks.
    const over = -spare;
    const holds = rows.filter((r) => r.action === "hold");
    const held = holds.reduce((s, r) => s + r.target, 0);
    const given = Math.min(over, held / 2);
    if (held > 0) for (const r of holds) r.target -= (given * r.target) / held;
    const grown = rows.filter((r) => r.target > r.now && r.action === "buy");
    const growth = grown.reduce((s, r) => s + r.target - r.now, 0);
    for (const r of grown) r.target -= ((over - given) * (r.target - r.now)) / growth;
  }

  const gap = (r: (typeof rows)[number]) => (r.target / 100) * (total + monthly) - r.value;
  let open = rows.filter((r) => r.action !== "sell" && gap(r) > 0).sort((a, b) => gap(b) - gap(a));
  // Drop the smallest until every order is big enough to place.
  const share = (r: (typeof rows)[number]) => (monthly * gap(r)) / open.reduce((s, x) => s + gap(x), 0);
  while (open.length > 1 && share(open.at(-1)!) < MIN_ORDER) open = open.slice(0, -1);
  for (const r of open.map((r) => [r, share(r)] as const)) r[0].invest = Math.floor(r[1] * 100) / 100;
  if (open[0]) open[0].invest = Math.round((open[0].invest + monthly - open.reduce((s, r) => s + r.invest, 0)) * 100) / 100;

  return {
    monthly,
    rows: rows.map(({ symbol, name, action, fund, now, target, invest, capped }) => ({
      symbol, name, action, now, target, invest,
      why: symbol === null ? "You own no fund yet. A fund spreads your money, so one bad company hurts less."
        : capped ? `One company should not be more than ${RULES.LARGE_WEIGHT}% of your money.`
        : action === "sell" ? "The signs are weak, so aim for a smaller share and add nothing."
        : fund && target > now + 0.5 ? "It spreads your money across many companies, so it takes the spare share."
        : action === "buy" ? "The signs are good, so aim for a bigger share."
        : "Keep about the same share.",
    })),
  };
}

export function planLine(r: PlanRow, currency: string): string {
  return `${r.symbol ?? r.name}: now ${r.now.toFixed(1)}%, aim for ${r.target.toFixed(1)}%. ${r.invest > 0 ? `Put in ${formatMoney(r.invest, currency)}` : "Add nothing"} this month. ${r.why}`;
}
