import type { MarketsSnapshot, StockPick } from "../contracts.ts";
import type { PortfolioContext } from "../context.ts";
import { getFundamentals } from "../compare/index.ts";
import { getMarkets } from "../markets/index.ts";
import { finnhub, hasFinnhub } from "../sources/finnhub.ts";
import { mapLimit } from "../sources/http.ts";
import { chooseSectors, rotate, scoreStock, sectorOf, toPick } from "./score.ts";

const PICKS = 3;
// Each company costs several Finnhub calls, and the free plan allows 60 a minute.
const MAX_SECTORS = 4;
const NAMES_PER_SECTOR = 3;

/** The only companies with made-up numbers in sample mode. */
const SAMPLE = new Set(["AMD", "INTC", "AVGO", "GOOGL", "AAPL", "AMZN", "F", "GM", "JPM", "JNJ", "XOM", "PG", "CAT"]);

export interface Picks {
  picks: StockPick[];
  notes: string[];
}

async function heldSectors(ctx: PortfolioContext) {
  const held = new Set<string>();
  const unknown: string[] = [];
  // A fund holds a bit of every sector, so it does not rule any out.
  const stocks = ctx.refs.filter((r) => r.kind === "stock");
  await mapLimit(stocks, 4, async (ref) => {
    let sector = sectorOf(ref);
    if (!sector && ref.finnhub && !ctx.sample) {
      const profile = await finnhub.profile(ref.finnhub).catch(() => null);
      sector = sectorOf(ref, profile?.finnhubIndustry);
    }
    if (sector) held.add(sector);
    else unknown.push(ref.symbol);
  });
  return { held, unknown };
}

/** Three ideas from sectors the owner does not hold. Fewer if the numbers can't be found. Never throws. */
export async function getPicks(
  ctx: PortfolioContext,
  now = new Date(),
  trends: Promise<MarketsSnapshot> = getMarkets(ctx.sample),
): Promise<Picks> {
  if (!ctx.sample && !hasFinnhub()) {
    return { picks: [], notes: ["Add FINNHUB_API_KEY (free from finnhub.io) to get stock ideas."] };
  }
  try {
    const [{ held, unknown }, markets] = await Promise.all([heldSectors(ctx), trends]);
    const notes = unknown.length
      ? [`We could not tell which sector ${unknown.join(", ")} belongs to, so an idea may overlap with it.`]
      : [];
    const sectors = chooseSectors(held, markets.sectors)
      .filter((s) => !ctx.sample || s.companies.some((c) => SAMPLE.has(c)))
      .slice(0, MAX_SECTORS);
    const picks: StockPick[] = [];
    for (const sector of sectors) {
      if (picks.length === PICKS) break;
      const names = ctx.sample
        ? sector.companies.filter((c) => SAMPLE.has(c)).slice(0, NAMES_PER_SECTOR)
        : rotate(sector.companies, NAMES_PER_SECTOR, now);
      const found = await mapLimit(names, 4, (symbol) => getFundamentals(symbol, ctx.sample));
      const best = found
        .flatMap((f) => {
          const scored = f && f.source !== "unavailable" ? scoreStock(f, sector.etf === "XLF") : null;
          return f && scored ? [{ f, scored }] : [];
        })
        .sort((a, b) => b.scored.score - a.scored.score)[0];
      const month = markets.sectors.find((t) => t.symbol === sector.etf)?.month ?? null;
      if (best) picks.push(toPick(best.f, sector, best.scored, month));
    }
    if (picks.length < PICKS) {
      notes.push(
        held.size > 8
          ? "You already own most sectors, so there are fewer than three new ones to suggest."
          : "Finnhub did not give enough numbers for three ideas. Try again in a few minutes.",
      );
    }
    return { picks, notes };
  } catch {
    return { picks: [], notes: ["Stock ideas could not be loaded. Try again in a few minutes."] };
  }
}
