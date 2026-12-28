import type { Metadata } from "next";
import { headers } from "next/headers";
import { Notes } from "@/components/Notes";
import { PortfolioError } from "@/components/PortfolioError";
import { calendarToken } from "@/lib/auth";
import type { EarningsEvent } from "@/lib/contracts";
import { loadContext } from "@/lib/context";
import { getEarnings } from "@/lib/earnings";
import { daysBetween, londonToday } from "@/lib/earnings/dates";
import { bigNumber, googleCalendarUrl } from "@/lib/earnings/ics";
import { verdict } from "@/lib/earnings/parse";
import { CopyLink } from "./CopyLink";
import styles from "./earnings.module.css";

export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const metadata: Metadata = { title: "Earnings · Portfolio Mentor" };

const show = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const longDate = (date: string) => show(date, { weekday: "short", day: "numeric", month: "long" });

function inDays(n: number) {
  return n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
}

function When({ event }: { event: EarningsEvent }) {
  return <>{longDate(event.date)}{event.time ? `, ${event.time}` : ", time not given"}</>;
}

function Expected({ event: e }: { event: EarningsEvent }) {
  const parts = [
    e.epsEstimate !== null && `profit per share ${e.epsEstimate.toFixed(2)}`,
    e.revenueEstimate !== null && `sales ${bigNumber(e.revenueEstimate)}`,
  ].filter(Boolean);
  return (
    <p className={`muted small-text ${styles.facts}`}>
      {parts.length > 0 ? `Analysts expect: ${parts.join(", ")}` : "No analyst estimates yet."}
    </p>
  );
}

function AddLink({ event, sample }: { event: EarningsEvent; sample: boolean }) {
  return (
    <a
      className={`small-text ${styles.add}`} href={googleCalendarUrl(event, sample)} target="_blank" rel="noopener noreferrer"
      aria-label={`Add ${event.name} earnings to Google Calendar`}
    >
      Add to Google Calendar
    </a>
  );
}

function Result({ label, actual, estimate, format }: {
  label: string; actual: number | null; estimate: number | null; format: (n: number) => string;
}) {
  if (actual === null) return null;
  const v = verdict(actual, estimate);
  return (
    <p className={`small-text ${styles.facts}`}>
      {label}: {format(actual)}
      {estimate !== null && <span className="muted"> versus {format(estimate)} expected</span>}
      {v && (
        <strong className={`${styles.verdict} ${v === "beat" ? "up" : v === "missed" ? "down" : ""}`}>
          {" "}{v === "beat" ? "▲ Beat" : v === "missed" ? "▼ Missed" : "Met"}
        </strong>
      )}
    </p>
  );
}

async function feedUrl(): Promise<{ url: string; local: boolean } | null> {
  const password = process.env.APP_PASSWORD;
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host"))?.split(",")[0]?.trim();
  if (!password || !host) return null;
  const local = /^(localhost|127(\.\d+){3}|\[::1\])(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? (local ? "http" : "https");
  return { url: `${proto}://${host}/api/calendar.ics?token=${await calendarToken(password)}`, local };
}

export default async function EarningsPage() {
  let ctx;
  try {
    ctx = await loadContext();
  } catch (error) {
    return <PortfolioError title="Earnings" error={error} />;
  }
  const [{ source, upcoming, recent, notes }, feed] = await Promise.all([getEarnings(ctx), feedUrl()]);
  const today = londonToday();
  const [next, ...later] = upcoming;
  const months = Map.groupBy(later, (e) => show(e.date, { month: "long", year: "numeric" }));

  return (
    <>
      <header className="page-head">
        <h1>Earnings</h1>
      </header>
      <p className="lead">
        Four times a year, most US companies publish how much they sold and earned. Their share price often jumps or drops
        that day.
      </p>
      <Notes source={source} notes={notes} />

      {next && (
        <section>
          <h2>Next up</h2>
          <div className={`card ${styles.next}`}>
            <div className="muted">{next.name} ({next.symbol})</div>
            <strong className="big">Reports {inDays(daysBetween(today, next.date))}</strong>
            <div><When event={next} /></div>
            <Expected event={next} />
            <AddLink event={next} sample={ctx.sample} />
          </div>
        </section>
      )}

      {source !== "unavailable" && (
        <section>
          <h2>Coming up in the next 90 days</h2>
          {!next && <p className="muted">No earnings dates found for your holdings.</p>}
          {next && later.length === 0 && <p className="muted">Nothing else has a date yet.</p>}
          {[...months].map(([month, events]) => (
            <div key={month}>
              <h3 className={styles.month}>{month}</h3>
              <ul className={styles.list}>
                {events.map((e) => (
                  <li key={e.symbol + e.date} className="card">
                    <div className="row">
                      <strong>{e.name} ({e.symbol})</strong>
                      <span className="right">{inDays(daysBetween(today, e.date))}</span>
                    </div>
                    <span className="muted small-text"><When event={e} /></span>
                    <Expected event={e} />
                    <AddLink event={e} sample={ctx.sample} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {recent.length > 0 && (
        <section>
          <h2>Recent results</h2>
          <ul className={styles.list}>
            {recent.map((e) => (
              <li key={e.symbol + e.date} className="card">
                <div className="row">
                  <strong>{e.name} ({e.symbol})</strong>
                  <span className="muted small-text right">{longDate(e.date)}</span>
                </div>
                <Result label="Profit per share" actual={e.epsActual} estimate={e.epsEstimate} format={(n) => n.toFixed(2)} />
                <Result label="Sales" actual={e.revenueActual} estimate={e.revenueEstimate} format={bigNumber} />
                {e.epsActual === null && e.revenueActual === null && (
                  <p className={`muted small-text ${styles.facts}`}>The results are not in our data yet.</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {upcoming.length + recent.length > 0 && (
        <section>
          <h2>What the words mean</h2>
          <ul className="card plan-list small-text" style={{ paddingLeft: 34 }}>
            <li><strong>Estimate:</strong> the average guess from analysts, the people paid to study the company.</li>
            <li>
              <strong>Beat or missed:</strong> the result was above or below that guess. A share can still fall after a
              beat, if investors hoped for more.
            </li>
            <li><strong>Profit per share:</strong> the company&apos;s profit divided by its number of shares.</li>
            <li>
              <strong>Before open, after close:</strong> before the US market opens (usually 2:30pm UK time) or after it
              closes (usually 9pm UK time).
            </li>
            <li>Amounts are in the currency the company reports in, which for US companies is dollars. Dates can change.</li>
          </ul>
        </section>
      )}

      <section>
        <h2>Put every date in your Google Calendar</h2>
        <div className="card">
          {feed ? (
            <>
              This private link keeps your calendar up to date by itself.
              {ctx.sample && " For now it holds sample events, each marked SAMPLE."}
              {feed.local && " It only works once the app is online, because Google can't reach your own computer."}
              <CopyLink url={feed.url} />
              <ol className={styles.steps}>
                <li>On a computer, open Google Calendar. The phone app does not have this option.</li>
                <li>On the left, next to &ldquo;Other calendars&rdquo;, press the plus sign and choose &ldquo;From URL&rdquo;.</li>
                <li>Paste the link and press &ldquo;Add calendar&rdquo;.</li>
              </ol>
              <p className="muted small-text" style={{ margin: 0 }}>
                Google checks for changes when it chooses, which can take a day.{" "}
                <strong>Don&apos;t share this link.</strong> Anyone who has it can see which companies you own. Changing
                your app password makes a new link and stops the old one.
              </p>
            </>
          ) : (
            "Set APP_PASSWORD in your hosting settings to get your private calendar link."
          )}
        </div>
      </section>

      <footer className="muted foot">
        {source === "live" && "Dates and estimates from Finnhub. "}Not financial advice.
      </footer>
    </>
  );
}
