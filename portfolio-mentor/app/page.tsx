import { getPortfolio, Trading212Error } from "@/lib/trading212";
import { formatMoney, formatPercent, formatSigned, toHoldings } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

function tone(n: number) {
  return n > 0 ? "up" : n < 0 ? "down" : "flat";
}

export default async function Dashboard() {
  let snapshot;
  try {
    snapshot = await getPortfolio();
  } catch (err) {
    const message =
      err instanceof Trading212Error ? err.message : "Could not reach Trading 212. Try again soon.";
    return (
      <main className="wrap">
        <h1>Portfolio Mentor</h1>
        <div className="notice error">{message}</div>
      </main>
    );
  }

  const { summary, positions, source, fetchedAt } = snapshot;
  const ccy = summary.currency;
  const inv = summary.investments;
  const pnlPct = inv.totalCost > 0 ? (inv.unrealizedProfitLoss / inv.totalCost) * 100 : 0;
  const holdings = toHoldings(positions);
  const updated = new Date(fetchedAt).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });

  return (
    <main className="wrap">
      <header className="top">
        <h1>Portfolio Mentor</h1>
        <span className="muted">Updated {updated}</span>
      </header>

      {source === "sample" && (
        <div className="notice">
          Showing sample data. Add your Trading 212 API key and secret in your hosting settings to see
          your ISA.
        </div>
      )}
      {source === "demo" && <div className="notice">Showing your Trading 212 practice account.</div>}

      <section className="tiles">
        <div className="tile">
          <span className="label">Total value</span>
          <span className="big">{formatMoney(summary.totalValue, ccy)}</span>
        </div>
        <div className="tile">
          <span className="label">Unrealised profit or loss</span>
          <span className={`big ${tone(inv.unrealizedProfitLoss)}`}>
            {formatSigned(inv.unrealizedProfitLoss, ccy)}
          </span>
          <span className={`small ${tone(pnlPct)}`}>{formatPercent(pnlPct)}</span>
        </div>
        <div className="tile">
          <span className="label">Invested</span>
          <span className="big">{formatMoney(inv.totalCost, ccy)}</span>
        </div>
        <div className="tile">
          <span className="label">Cash</span>
          <span className="big">{formatMoney(summary.cash.availableToTrade, ccy)}</span>
        </div>
      </section>

      <section>
        <h2>Holdings ({holdings.length})</h2>
        {holdings.length === 0 ? (
          <p className="muted">No open positions.</p>
        ) : (
          <ul className="holdings">
            {holdings.map((h) => (
              <li key={h.symbol + h.name} className="holding">
                <div className="row">
                  <div>
                    <strong>{h.symbol}</strong>
                    <div className="muted name">{h.name}</div>
                  </div>
                  <div className="right">
                    <strong>{formatMoney(h.value, ccy)}</strong>
                    <div className={tone(h.pnl)}>
                      {formatSigned(h.pnl, ccy)} ({formatPercent(h.pnlPercent)})
                    </div>
                  </div>
                </div>
                <div className="row muted detail">
                  <span>
                    {h.quantity.toLocaleString("en-GB", { maximumFractionDigits: 4 })} shares · avg{" "}
                    {formatMoney(h.averagePrice, h.priceCurrency)} · now{" "}
                    {formatMoney(h.currentPrice, h.priceCurrency)}
                  </span>
                  <span>{h.weightPercent.toFixed(1)}% of portfolio</span>
                </div>
                <div className="bar">
                  <div style={{ width: `${Math.min(h.weightPercent, 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="muted foot">
        Data from Trading 212. Profit and loss is before tax and fees. Not financial advice.
      </footer>
    </main>
  );
}
