import type { Metadata } from "next";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { Sparkline } from "@/components/Sparkline";
import type { Trend } from "@/lib/contracts";
import { loadContext } from "@/lib/context";
import { getMarkets } from "@/lib/markets";
import { INDEXES } from "@/lib/markets/info";
import { meaningFor, sectorStory } from "@/lib/markets/mood";
import { formatPercent } from "@/lib/portfolio";
import { Gauge } from "./Gauge";
import styles from "./markets.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Markets · Portfolio Mentor" };

const percent = (n: number | null) => (n === null ? "n/a" : formatPercent(n));

function Change({ label, value, plain }: { label: string; value: number | null; plain: boolean }) {
  const tone = plain || !value ? undefined : value > 0 ? "up" : "down";
  return (
    <div>
      <dt>{label}</dt>
      <dd className={tone}>{percent(value)}</dd>
    </div>
  );
}

function IndexCard({ trend }: { trend: Trend }) {
  const info = INDEXES.find((i) => i.symbol === trend.symbol);
  const decimals = info?.decimals ?? 2;
  // A rise in these is not simply good or bad news, so they stay uncoloured.
  const plain = !["^GSPC", "^NDX", "^FTSE", "^FTMC"].includes(trend.symbol);
  return (
    <article className={`card ${styles.index}`}>
      <div className="row">
        <strong>{trend.name}</strong>
        <strong>
          {trend.price === null
            ? "n/a"
            : (info?.prefix ?? "") +
              trend.price.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
        </strong>
      </div>
      <span className={`muted ${styles.about}`}>{info?.about}</span>
      <Sparkline points={trend.points} label={trend.name} prefix={info?.prefix} decimals={decimals} />
      <dl className={styles.changes}>
        <Change label="Day" value={trend.day} plain={plain} />
        <Change label="Week" value={trend.week} plain={plain} />
        <Change label="Month" value={trend.month} plain={plain} />
      </dl>
    </article>
  );
}

function Sectors({ sectors }: { sectors: Trend[] }) {
  const max = Math.max(0.01, ...sectors.map((s) => Math.abs(s.month ?? 0)));
  const story = sectorStory(sectors);
  return (
    <div className="card">
      {story && <p style={{ marginTop: 0 }}><strong>{story}</strong></p>}
      <table className={styles.sectors}>
        <thead>
          <tr>
            <th scope="col">Sector</th>
            <th scope="col" className={styles.barCell} aria-label="Month change as a bar" />
            <th scope="col">Month</th>
            <th scope="col">Week</th>
          </tr>
        </thead>
        <tbody>
          {sectors.map((s) => (
            <tr key={s.symbol} title={s.month === null ? undefined : `${s.name}: ${percent(s.month)} over a month`}>
              <th scope="row">{s.name}</th>
              <td className={styles.barCell} aria-hidden>
                <span className={styles.track}>
                  {s.month !== null && s.month !== 0 && (
                    <span
                      className={`${styles.fill} ${s.month > 0 ? styles.rise : styles.fall}`}
                      style={{ width: `${(Math.abs(s.month) / max) * 50}%` }}
                    />
                  )}
                </span>
              </td>
              <td>{percent(s.month)}</td>
              <td className="muted">{percent(s.week)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small-text" style={{ marginBottom: 0 }}>
        A sector is a group of similar companies. We work this out from price moves in one US fund per sector: when a
        sector rises more than others, buyers are usually keener on it. It does not track actual money, and last month&apos;s
        winners may not be next month&apos;s.
      </p>
    </div>
  );
}

export default async function MarketsPage() {
  let markets;
  try {
    markets = await getMarkets((await loadContext()).sample);
  } catch (error) {
    return <PortfolioError title="Markets" error={error} />;
  }
  const { fearGreed: mood, indexes, sectors } = markets;

  return (
    <>
      <header className="page-head">
        <h1>Markets</h1>
      </header>
      <p className="lead">The mood of the market, how the main markets are doing, and which sectors are in favour.</p>
      <Notes source={markets.source} notes={markets.notes} />

      {mood && (
        <section>
          <h2>Fear and Greed</h2>
          <div className={`card ${styles.mood}`}>
            <Gauge score={mood.score} rating={mood.rating} />
            <div>
              <p>
                <strong>What it means for you.</strong> {meaningFor(mood.rating)}
              </p>
              {(mood.weekAgo !== null || mood.monthAgo !== null) && (
                <p className="muted">
                  {[
                    mood.weekAgo !== null && `A week ago: ${mood.weekAgo}`,
                    mood.monthAgo !== null && `A month ago: ${mood.monthAgo}`,
                  ].filter(Boolean).join(" · ")}
                </p>
              )}
              <p className="muted small-text">
                0 is extreme fear and 100 is extreme greed.{" "}
                {mood.from === "cnn" && "Score from CNN, based on US shares."}
                {mood.from === "estimate" &&
                  "This is our own estimate, not CNN's score. It averages two things: how bumpy investors expect US shares to be (the VIX), and whether the S&P 500 is above or below its average for the last six months."}
                {mood.from === "sample" && "This score is made up."}
              </p>
            </div>
          </div>
        </section>
      )}

      {indexes.length > 0 && (
        <section>
          <h2>Main markets</h2>
          <div className={styles.cards}>
            {indexes.map((t) => <IndexCard key={t.symbol} trend={t} />)}
          </div>
        </section>
      )}

      {sectors.length > 0 && (
        <section>
          <h2>Where money seems to be moving</h2>
          <Sectors sectors={sectors} />
        </section>
      )}

      <footer className="muted foot">
        {markets.source === "live" && "Prices from Yahoo Finance, which can be delayed. "}
        A month here means 21 trading days. Not financial advice.
      </footer>
    </>
  );
}
