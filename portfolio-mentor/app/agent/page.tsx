import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Chat } from "@/components/Chat";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { marketStatus } from "@/lib/agent/hours";
import { getSuggestions } from "@/lib/agent/index";
import { buildPlan, MONTHLY_COOKIE, readMonthly } from "@/lib/agent/plan";
import { pairHoldings } from "@/lib/agent/rules";
import { getCalendar } from "@/lib/calendar";
import { comingUp } from "@/lib/calendar/parse";
import { loadContext } from "@/lib/context";
import type { Action } from "@/lib/contracts";
import { londonToday } from "@/lib/earnings/dates";
import { formatMoney } from "@/lib/portfolio";
import { hasAI } from "@/lib/sources/ai";
import { saveMonthly } from "./actions";
import styles from "./agent.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Agent · Portfolio Mentor" };

const ACTION: Record<Action, { label: string; style?: string }> = {
  buy: { label: "▲ Buy", style: styles.buy },
  sell: { label: "▼ Sell some", style: styles.sell },
  hold: { label: "● Hold" },
};
const URGENCY = { high: "Urgent", normal: "Worth a look", low: "No rush" };
const REFRESH_SECONDS = 60;

const day = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function AgentPage() {
  let ctx;
  try {
    ctx = await loadContext();
  } catch (err) {
    return <PortfolioError title="Agent" error={err} />;
  }
  const [report, calendar, jar] = await Promise.all([getSuggestions(ctx), getCalendar(ctx), cookies()]);
  const { summary, fetchedAt } = ctx.snapshot;
  const plan = buildPlan(pairHoldings(ctx), report.suggestions, readMonthly(jar.get(MONTHLY_COOKIE)?.value));
  const bigDays = comingUp(calendar.events, londonToday(), 14).slice(0, 4);
  const money = (n: number) => formatMoney(n, summary.currency);
  const stocks = ctx.refs.filter((r) => r.kind === "stock");
  const starters = [
    "How is my portfolio doing?",
    "What is my biggest risk?",
    ...(report.suggestions[0] ? [`Why do you suggest that for ${report.suggestions[0].name}?`] : []),
    ...(stocks.length > 1 ? [`Compare ${stocks[0]!.name} and ${stocks[1]!.name}`] : []),
    "How should I split my monthly money?",
    "What big days are coming up?",
    "When are the next results?",
  ];
  const basicNote = !hasAI() ? undefined : ctx.sample ? "Basic answers while sample data is showing." : "Basic answer.";

  return (
    <>
      <header className="page-head">
        <h1>Agent</h1>
      </header>
      <AutoRefresh seconds={REFRESH_SECONDS} />
      <p className="lead">
        Read from your account at{" "}
        {new Date(fetchedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}.
        It checks again every minute while this page is open.
      </p>
      <Notes source={report.source} notes={report.notes} />

      <div className={`card ${styles.markets}`}>
        {marketStatus(new Date()).map((m) => (
          <div key={m.name}>
            <strong>{m.name}:</strong> {m.text}
          </div>
        ))}
        <div className="muted small-text">Monday to Friday hours. Bank holidays are not tracked.</div>
      </div>

      <section>
        <h2>Buy, hold or sell</h2>
        {report.suggestions.length === 0 ? (
          <div className="card">No holdings yet. Suggestions appear here once you own something.</div>
        ) : (
          <ul className={styles.list}>
            {report.suggestions.map((s, i) => (
              <li key={`${s.symbol}-${i}`} className="card">
                <div className={styles.top}>
                  <span className={`${styles.badge} ${ACTION[s.action].style ?? ""}`}>{ACTION[s.action].label}</span>
                  <strong>{s.symbol}</strong>
                  <span className={s.urgency === "high" ? styles.urgent : "muted small-text"}>{URGENCY[s.urgency]}</span>
                </div>
                <p className={styles.headline}>{s.headline}</p>
                <details className={styles.why}>
                  <summary>Why</summary>
                  <ul className={styles.reasons}>
                    {s.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small-text">
          What famous investors are buying is not included, because we found no reliable free source for it.
        </p>
      </section>

      {plan.rows.length > 0 && (
        <section>
          <h2>Your monthly plan</h2>
          <div className="card">
            <p className={styles.intro}>
              Putting in the same amount every month is called dollar cost averaging. You buy more when prices are low
              and less when they are high, so you don&apos;t have to guess the best day.
            </p>
            <form action={saveMonthly} className={styles.amount}>
              <label htmlFor="monthly">I can add each month ({summary.currency})</label>
              <input id="monthly" name="monthly" type="number" inputMode="decimal" min="1" max="100000" step="0.01" defaultValue={plan.monthly} key={plan.monthly} required />
              <button type="submit">Update</button>
            </form>
            <ul className={styles.plan}>
              {plan.rows.map((r, i) => (
                <li key={`${r.symbol}-${i}`}>
                  <div className="row">
                    <strong>{r.symbol ?? r.name}</strong>
                    <strong className={`right ${r.invest > 0 ? "up" : "muted"}`}>{r.invest > 0 ? `Add ${money(r.invest)}` : "Add nothing"}</strong>
                  </div>
                  <div className="small-text">Now {r.now.toFixed(1)}% of your holdings. Aim for {r.target.toFixed(1)}%.</div>
                  <div className="muted small-text">{r.why}</div>
                </li>
              ))}
            </ul>
            <p className={`muted small-text ${styles.intro}`}>
              You have {money(summary.cash.availableToTrade)} in cash
              {summary.cash.availableToTrade >= plan.monthly
                ? `, enough for ${Math.floor(summary.cash.availableToTrade / plan.monthly)} ${Math.floor(summary.cash.availableToTrade / plan.monthly) === 1 ? "month" : "months"} of this plan.`
                : ", less than one month of this plan."}{" "}
              The targets come from simple rules: no company above 15%, less in weak ones, the rest in funds. They
              don&apos;t know your age, savings or debts.
            </p>
          </div>
        </section>
      )}

      {bigDays.length > 0 && (
        <section>
          <h2>Big days coming up</h2>
          <div className="card">
            <ul className={styles.plan}>
              {bigDays.map((e) => (
                <li key={e.id}>
                  <strong>{day(e.date)}{e.time && `, ${e.time}`}: {e.title}</strong> <span className="muted">({e.place})</span>
                  <div className="muted small-text">{e.effect}</div>
                </li>
              ))}
            </ul>
            <Link href="/calendar">Open the calendar</Link>
          </div>
        </section>
      )}

      <section>
        <h2>Ask your agent</h2>
        <Chat starters={starters} basicNote={basicNote} />
      </section>

      <footer className="muted foot">Not financial advice. Suggestions come from simple rules, and you make every trade yourself.</footer>
    </>
  );
}
