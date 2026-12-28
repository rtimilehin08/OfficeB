import { sectionFor } from "@/lib/sections";
import { Icon } from "./Icon";

export function ComingSoon({ href }: { href: string }) {
  const s = sectionFor(href);
  return (
    <>
      <header className="page-head">
        <h1>{s.label}</h1>
      </header>
      <p className="lead">{s.summary}</p>
      <div className="card soon-card">
        <div className="soon-title">
          <Icon name={s.icon} size={22} />
          <strong>Coming soon</strong>
        </div>
        <p className="muted">This section will show:</p>
        <ul className="plan-list">
          {s.plans.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
