import type { Metadata } from "next";
import { Chat } from "@/components/Chat";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { marketStatus } from "@/lib/agent/hours";
import { getSuggestions } from "@/lib/agent/index";
import { loadContext } from "@/lib/context";
import type { Action } from "@/lib/contracts";
import { hasAI } from "@/lib/sources/ai";
import styles from "./agent.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Agent · Portfolio Mentor" };

const ACTION: Record<Action, { label: string; style?: string }> = {
  "buy more": { label: "Buy more", style: styles.buy },
  trim: { label: "Trim (sell a little)", style: styles.trim },
  watch: { label: "Watch", style: styles.watch },
  hold: { label: "Hold" },
};
const URGENCY = { high: "Urgent", normal: "Worth a look", low: "No rush" };

export default async function AgentPage() {
  let ctx;
  try {
    ctx = await loadContext();
  } catch (err) {
    return <PortfolioError title="Agent" error={err} />;
  }
  const report = await getSuggestions(ctx);
  const stocks = ctx.refs.filter((r) => r.kind === "stock");
  const starters = [
    "How is my portfolio doing?",
    "What is my biggest risk?",
    ...(report.suggestions[0] ? [`Why do you suggest that for ${report.suggestions[0].name}?`] : []),
    ...(stocks.length > 1 ? [`Compare ${stocks[0]!.name} and ${stocks[1]!.name}`] : []),
    "What is in the news?",
    "When are the next results?",
  ];
  const basicNote = !hasAI() ? undefined : ctx.sample ? "Basic answers while sample data is showing." : "Basic answer.";

  return (
    <>
      <header className="page-head">
        <h1>Agent</h1>
      </header>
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
        <h2>Suggestions</h2>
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
                <ul className={styles.reasons}>
                  {s.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small-text">
          What famous investors are buying is not included, because we found no reliable free source for it.
        </p>
      </section>

      <section>
        <h2>Ask your agent</h2>
        <Chat starters={starters} basicNote={basicNote} />
      </section>

      <footer className="muted foot">Not financial advice. Suggestions come from simple rules, and you make every trade yourself.</footer>
    </>
  );
}
