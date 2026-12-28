import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { SECTIONS } from "@/lib/sections";

export const metadata: Metadata = { title: "More · Portfolio Mentor" };

export default function MorePage() {
  return (
    <>
      <header className="page-head">
        <h1>More</h1>
      </header>
      <ul className="more-list">
        {SECTIONS.filter((s) => !s.primary).map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="card more-link">
              <Icon name={s.icon} size={22} />
              <div>
                <strong>{s.label}</strong>
                <div className="muted small-text">{s.summary}</div>
              </div>
              {!s.ready && <span className="soon">Soon</span>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
