import type { Metadata } from "next";
import Link from "next/link";
import { Chat } from "@/components/Chat";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { findAlternatives, getFundamentals, getPeers, SAMPLE_SYMBOLS } from "@/lib/compare";
import { parseTicker } from "@/lib/compare/map";
import { compareStocks, type Winner } from "@/lib/compare/verdict";
import { loadContext, type PortfolioContext } from "@/lib/context";
import type { Fundamentals } from "@/lib/contracts";
import { formatMoney, formatPercent } from "@/lib/portfolio";
import { hasFinnhub } from "@/lib/sources/finnhub";
import { mapLimit } from "@/lib/sources/http";
import { toStockRef, type StockRef } from "@/lib/stocks";
import styles from "./compare.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Compare · Portfolio Mentor" };

/** Each chip costs one Finnhub call, so only the biggest holdings get one. */
const MAX_CHIPS = 12;

type Params = Record<string, string | string[] | undefined>;

/** Company shares we have figures for, biggest holding first. */
function comparable(ctx: PortfolioContext): { ref: StockRef; ticker: string }[] {
  return [...ctx.snapshot.positions]
    .sort((x, y) => y.walletImpact.currentValue - x.walletImpact.currentValue)
    .map((p) => toStockRef(p.instrument.ticker, p.instrument.name))
    .filter((ref) => ref.kind === "stock")
    .flatMap((ref) => {
      const ticker = ctx.sample ? ref.symbol : ref.finnhub;
      return ticker ? [{ ref, ticker }] : [];
    });
}

export default async function ComparePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  let ctx: PortfolioContext;
  try {
    ctx = await loadContext();
  } catch (error) {
    return <PortfolioError title="Compare" error={error} />;
  }

  const ready = ctx.sample || hasFinnhub();
  const typed = (key: string) => (typeof params[key] === "string" ? (params[key] as string).trim() : "");
  const a = parseTicker(params.a);
  const b = parseTicker(params.b);
  const stocks = comparable(ctx);
  const owned = (t: string | null) => stocks.find((s) => s.ticker === t)?.ticker;
  const chosen = owned(parseTicker(params.alt)) ?? owned(a) ?? stocks[0]?.ticker ?? null;

  const problems: string[] = [];
  if (typed("a") || typed("b")) {
    if (!a || !b) problems.push("Enter two stock tickers. A ticker is the short code for a share, such as AAPL for Apple.");
    else if (a === b) problems.push("Those are the same stock. Pick two different ones.");
  }
  // A London ticker can belong to a different company in the US.
  for (const t of new Set([a, b])) {
    const clash = !ctx.sample && t && !owned(t) && ctx.refs.find((r) => r.symbol === t && !r.finnhub);
    if (clash) problems.push(`${t} here means the US listing, which may not be your ${clash.name}. Check the company name.`);
  }

  const pair = ready && a && b && a !== b ? ([a, b] as const) : null;
  const [figures, rivals, alternatives] = await Promise.all([
    pair ? Promise.all([getFundamentals(pair[0], ctx.sample), getFundamentals(pair[1], ctx.sample)]) : null,
    ready ? mapLimit(stocks.slice(0, MAX_CHIPS), 4, (s) => getPeers(s.ticker, ctx.sample)) : [],
    ready && chosen ? findAlternatives(chosen, ctx.sample) : null,
  ]);
  const chips = stocks.slice(0, MAX_CHIPS).flatMap(({ ticker }, i) => {
    const rival = rivals[i]?.[0];
    return rival ? [{ ticker, rival }] : [];
  });
  const missing = figures?.filter((f) => f.source === "unavailable").map((f) => f.symbol) ?? [];

  const notes = [
    ...(ready ? [] : ["To compare stocks, add a free Finnhub key as FINNHUB_API_KEY in your hosting settings."]),
    "Only US shares are covered. The free data leaves out funds and shares listed outside the US.",
    ...(ctx.sample ? [`You can try: ${SAMPLE_SYMBOLS.filter((s) => s !== "VUSA").join(", ")}.`] : []),
  ];

  return (
    <>
      <header className="page-head">
        <h1>Compare</h1>
      </header>
      <Notes source={ctx.sample ? "sample" : ready ? "live" : "unavailable"} notes={notes} />

      <section className="card">
        <form method="get" className={styles.form}>
          <TickerField name="a" label="First stock" value={a ?? ""} />
          <TickerField name="b" label="Second stock" value={b ?? ""} />
          <button className={styles.button}>Compare</button>
        </form>
        <datalist id="holdings">
          {stocks.map(({ ref, ticker }) => (
            <option key={ticker} value={ticker}>{ref.name}</option>
          ))}
        </datalist>
        {chips.length > 0 && (
          <ul className={styles.chips} aria-label="Your stocks against their closest rival">
            {chips.map(({ ticker, rival }) => (
              <li key={ticker}>
                <Link className={styles.chip} prefetch={false} href={`/compare?${new URLSearchParams({ a: ticker, b: rival })}`}>
                  {ticker} vs {rival}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {problems.map((p) => (
        <div key={p} className="notice">{p}</div>
      ))}
      {missing.length > 0 && (
        <div className="notice">
          No figures for {missing.join(" or ")}. Check the ticker, or try again in a minute if it is a US share.
        </div>
      )}
      {figures && missing.length === 0 && <SideBySide a={figures[0]} b={figures[1]} />}

      {ready && chosen && (
        <section>
          <h2>Cheaper alternatives</h2>
          <div className="card">
            <p className="lead small-text">
              Similar companies that cost less for their profit or sales, with growth or profit margin that holds up.
            </p>
            <form method="get" className={styles.form}>
              {pair && <input type="hidden" name="a" value={pair[0]} />}
              {pair && <input type="hidden" name="b" value={pair[1]} />}
              <label className={styles.field} style={{ gridColumn: "span 2" }}>
                <span className="label">Your stock</span>
                <select key={chosen} name="alt" defaultValue={chosen}>
                  {stocks.map(({ ref, ticker }) => (
                    <option key={ticker} value={ticker}>{ref.name} ({ticker})</option>
                  ))}
                </select>
              </label>
              <button className={styles.button}>Find</button>
            </form>
            <div className={styles.list}>
              {alternatives === null && <p className="muted">There are not enough figures to check rivals for {chosen} right now.</p>}
              {alternatives?.length === 0 && <p className="muted">None of the rivals we checked for {chosen} is clearly cheaper and holding up.</p>}
              {alternatives?.map((alt) => (
                <div key={alt.symbol}>
                  <h3 style={{ margin: "16px 0 0", fontSize: 15 }}>{alt.name} ({alt.symbol})</h3>
                  <ul className={styles.reasons}>
                    {alt.reasons.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                  <Link className={styles.chip} prefetch={false} href={`/compare?${new URLSearchParams({ a: chosen, b: alt.symbol, alt: chosen })}`}>
                    Compare {chosen} vs {alt.symbol}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section>
        <h2>Ask a follow-up</h2>
        <Chat
          starters={
            pair && missing.length === 0
              ? [`What are the main risks with ${pair[0]} and ${pair[1]}?`, `Is ${pair[0]} expensive compared with ${pair[1]}?`, "What does profit margin mean?"]
              : [...(chosen ? [`How does ${chosen} compare with its rivals?`] : []), "What makes a stock cheap or expensive?", "What does profit margin mean?"]
          }
        />
      </section>

      <footer className="muted foot">
        {ctx.sample ? "All figures here are made up." : "Company figures and rivals from Finnhub."} A cheaper share is not
        always a better one. Not financial advice.
      </footer>
    </>
  );
}

function TickerField({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <label className={styles.field}>
      <span className="label">{label}</span>
      {/* key: a chip changes the address without a full reload, and defaultValue alone would go stale */}
      <input
        key={value} name={name} defaultValue={value} list="holdings" placeholder="Such as AAPL" required maxLength={10}
        pattern="[A-Za-z0-9.\-]{1,10}" title="Letters, numbers, dots and dashes, up to 10" autoComplete="off" autoCapitalize="characters" spellCheck={false}
      />
    </label>
  );
}

function SideBySide({ a, b }: { a: Fundamentals; b: Fundamentals }) {
  const { measures, summary } = compareStocks(a, b);
  const mark = (winner: Winner, side: "a" | "b") =>
    winner === side ? <span className="up small-text">✓ Looks better</span>
      : winner === "tie" ? <span className="muted small-text">About even</span>
        : winner === "unknown" ? <span className="muted small-text">Not judged</span> : null;
  return (
    <section>
      <h2>{a.name} vs {b.name}</h2>
      <div className="card">
        <ul className={styles.summary}>
          {summary.map((s) => <li key={s}>{s}</li>)}
        </ul>
      </div>
      <div className="card" style={{ marginTop: 10 }}>
        <table className={styles.table}>
          <thead>
            <tr>
              <CompanyHead f={a} />
              <CompanyHead f={b} />
            </tr>
          </thead>
          {measures.map((m) => (
            <tbody key={m.key}>
              <tr>
                <th colSpan={2} scope="rowgroup" className={styles.measure}>
                  <strong>{m.label}</strong>
                  <div className="muted small-text">{m.meaning}</div>
                  {m.note && <div className="small-text">{m.note}</div>}
                </th>
              </tr>
              <tr>
                <td className={styles.value}><strong>{m.a}</strong>{mark(m.winner, "a")}</td>
                <td className={styles.value}><strong>{m.b}</strong>{mark(m.winner, "b")}</td>
              </tr>
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

function CompanyHead({ f }: { f: Fundamentals }) {
  const day = f.dayChangePercent;
  return (
    <th scope="col">
      <strong>{f.symbol}</strong>
      <div className="muted small-text">{f.name}</div>
      <div>{f.price === null ? "No price" : formatMoney(f.price, f.currency)}</div>
      {day !== null && (
        <div className={`small-text ${day > 0 ? "up" : day < 0 ? "down" : "muted"}`}>{formatPercent(day)} latest day</div>
      )}
      {f.week52Low !== null && f.week52High !== null && (
        <div className="muted small-text">
          Past year: {formatMoney(f.week52Low, f.currency)} to {formatMoney(f.week52High, f.currency)}
        </div>
      )}
      {f.marketCapMillions !== null && (
        <div className="muted small-text">Company size: {companySize(f.marketCapMillions, f.currency)}</div>
      )}
    </th>
  );
}

function companySize(millions: number, currency: string): string {
  const sign = currency === "USD" ? "$" : "£";
  if (millions >= 1_000_000) return `${sign}${(millions / 1_000_000).toFixed(2)} trillion`;
  if (millions >= 1_000) return `${sign}${(millions / 1_000).toFixed(0)} billion`;
  return `${sign}${millions.toFixed(0)} million`;
}
