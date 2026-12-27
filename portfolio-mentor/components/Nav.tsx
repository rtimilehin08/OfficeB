"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS } from "@/lib/sections";
import { Icon } from "./Icon";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function Nav() {
  const pathname = usePathname();
  const primary = SECTIONS.filter((s) => s.primary);
  const moreActive =
    pathname === "/more" || SECTIONS.some((s) => !s.primary && isActive(pathname, s.href));

  return (
    <>
      {/* Computer: sidebar with every section */}
      <nav className="sidebar" aria-label="Sections">
        <div className="brand">
          <Icon name="markets" size={22} />
          <span>Portfolio Mentor</span>
        </div>
        {SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className={`side-link ${isActive(pathname, s.href) ? "active" : ""}`}
            aria-current={isActive(pathname, s.href) ? "page" : undefined}
          >
            <Icon name={s.icon} />
            <span>{s.label}</span>
            {!s.ready && <span className="soon">Soon</span>}
          </Link>
        ))}
      </nav>

      {/* Phone: bottom tab bar, with the rest under More */}
      <nav className="tabbar" aria-label="Sections">
        {primary.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className={`tab ${isActive(pathname, s.href) ? "active" : ""}`}
            aria-current={isActive(pathname, s.href) ? "page" : undefined}
          >
            <Icon name={s.icon} size={22} />
            <span>{s.label}</span>
          </Link>
        ))}
        <Link href="/more" className={`tab ${moreActive ? "active" : ""}`}>
          <Icon name="more" size={22} />
          <span>More</span>
        </Link>
      </nav>
    </>
  );
}
