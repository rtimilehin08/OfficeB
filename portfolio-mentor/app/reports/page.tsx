import type { Metadata } from "next";
import { Suspense } from "react";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { loadContext, type PortfolioContext } from "@/lib/context";
import { hasEmail } from "@/lib/email";
import { formatMoney, formatPercent, formatSigned } from "@/lib/portfolio";
import { breakdown, type Row, type Slice } from "@/lib/reports/breakdown";
import { REPORTS } from "@/lib/reports/kinds";
import { getPicks } from "@/lib/reports/picks";
import { EmailCards } from "./EmailCards";
import styles from "./reports.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export const metadata: Metadata = { title: "Reports · Portfolio Mentor" };

const tone = (n: number) => (n > 0 ? "up" : n < 0 ? "down" : "flat");

function Slices({ title, help, slices, currency }: { title: string; help: string; slices: Slice[]; currency: string }) {
  return (
    <div className="card">
      <strong>{title}</strong>
      <p className="muted small-text">{help}</p>
      {slices.map((s) => (
        <div key={s.label} className={styles.slice}>
          <div className="row small-text">
            <span>{s.label}</span>
            <span className="right">
              {s.percent.toFixed(1)}% · {formatMoney(s.value, currency)}
            </span>
          </div>
          <div className="bar">
            <div style={{ width: `${Math.min(s.percent, 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Extreme({ label, row, currency }: { label: string; row: Row; currency: string }) {
  return (
    <div className="card">
      <span className="label">{label}</span>
      <div className="row">
        <div>
          <strong>{row.symbol}</strong>
          <div className="muted name">{row.name}</div>
        </div>
        <div className={`right ${tone(row.pnl)}`}>
          <strong>{formatPercent(row.pnlPercent)}</strong>
          <div>{formatSigned(row.pnl, currency)}</div>
        </div>
      </div>
    </div>
  );
}

async function PickList({ ctx }: { ctx: PortfolioContext }) {
  const { picks, notes } = await getPicks(ctx);
  return (
    <>
      <Notes source={ctx.sample ? "unavailable" : "live"} notes={notes} />
      <ul className={styles.list}>
        {picks.map((p) => (
          <li key={p.symbol} className="card">
            <div className="row">
              <div>
                <strong>{p.symbol}</strong>
                <div className="muted name">{p.name}</div>
              </div>
              <span className="muted small-text right">{p.sector}</span>
            </div>
            <ul className={`${styles.why} small-text`}>
              {p.why.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            <div className="small-text">
              <strong>Risk:</strong> {p.risk}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default async function ReportsPage() {
  let ctx: PortfolioContext;
  try {
    ctx = await loadContext();
  } catch (error) {
    return <PortfolioError title="Reports" error={error} />;
  }
  const b = breakdown(ctx);
  const c = b.currency;
  const missingKeys = ["GMAIL_ADDRESS", "GMAIL_APP_PASSWORD", "CRON_SECRET"].filter((k) => !process.env[k]?.trim());

  return (
    <>
      <header className="page-head">
        <h1>Reports</h1>
      </header>
      <Notes source={ctx.sample ? "sample" : "live"} />
      <p className="lead">Your monthly report as it stands right now, and the emails this app sends you.</p>

      <section className="tiles">
        <div className="tile">
          <span className="label">Total value</span>
          <span className="big">{formatMoney(b.total, c)}</span>
          <span className="small muted">Investments plus cash</span>
        </div>
        <div className="tile">
          <span className="label">{b.pnl < 0 ? "Loss so far" : "Profit so far"}</span>
          <span className={`big ${tone(b.pnl)}`}>{formatSigned(b.pnl, c)}</span>
          <span className={`small ${tone(b.pnl)}`}>{formatPercent(b.pnlPercent)}</span>
        </div>
        <div className="tile">
          <span className="label">You put in</span>
          <span className="big">{formatMoney(b.invested, c)}</span>
          <span className="small muted">Cost of what you hold now</span>
        </div>
        <div className="tile">
          <span className="label">Cash ready to invest</span>
          <span className="big">{formatMoney(b.cash, c)}</span>
          {b.cashSetAside > 0 && <span className="small muted">Plus {formatMoney(b.cashSetAside, c)} set aside</span>}
        </div>
      </section>

      {b.rows.length > 0 && (
        <section>
          <h2>Breakdown</h2>
          <div className={styles.pair}>
            <Slices
              title="By holding"
              help="How much of your invested money is in each one."
              slices={b.rows.map((r) => ({ label: r.symbol, value: r.value, percent: r.weightPercent }))}
              currency={c}
            />
            <div className={styles.list}>
              <Slices
                title="By market"
                help="The country where each holding is listed. A UK fund can still own US companies."
                slices={b.byMarket}
                currency={c}
              />
              <Slices
                title="Funds and single companies"
                help="A fund holds many companies at once, so one bad company hurts it less."
                slices={b.byKind}
                currency={c}
              />
            </div>
          </div>
        </section>
      )}

      {b.best && b.worst && (
        <section>
          <h2>Best and worst since you bought</h2>
          <div className={styles.pair}>
            <Extreme label="Best" row={b.best} currency={c} />
            <Extreme label="Worst" row={b.worst} currency={c} />
          </div>
        </section>
      )}

      <section>
        <h2>Three stock ideas</h2>
        <p className="muted small-text">
          Large US companies in sectors (groups of similar companies) where you own no single company, leaning to
          sectors that rose most this month. We check price, sales growth, profit, debt and analyst views. The group
          we look at changes each month. These are ideas to research, not instructions to buy.
        </p>
        <Suspense fallback={<p className="muted">Checking companies…</p>}>
          <PickList ctx={ctx} />
        </Suspense>
      </section>

      <section>
        <h2>Emails to you</h2>
        {missingKeys.length > 0 && (
          <div className="notice">
            Emails are not fully set up. Add {missingKeys.join(", ")} in your hosting settings.
            {missingKeys.includes("CRON_SECRET") && " CRON_SECRET is any long random text, and lets the emails send on time."}
          </div>
        )}
        {ctx.sample && (
          <p className="muted small-text">
            Scheduled emails stay off while the app shows sample data. The buttons send a sample marked [SAMPLE].
          </p>
        )}
        <EmailCards reports={REPORTS} canSend={hasEmail()} />
      </section>

      <footer className="muted foot">
        Data from Trading 212, Finnhub and Yahoo Finance. Profit and loss is before tax and fees. Not financial advice.
      </footer>
    </>
  );
}
