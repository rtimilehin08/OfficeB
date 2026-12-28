"use client";

import { useState, type PointerEvent } from "react";

const W = 240;
const H = 56;
const PAD = 7;

/** A small price line. Point at it or touch it to read a day's value. */
export function Sparkline({
  points, label, prefix = "", decimals = 2,
}: { points: number[]; label: string; prefix?: string; decimals?: number }) {
  const [active, setActive] = useState<number | null>(null);
  if (points.length < 2) return null;

  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const last = points.length - 1;
  const x = (i: number) => PAD + (i / last) * (W - PAD * 2);
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - PAD * 2);
  const line = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const money = (v: number) =>
    prefix + v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  function track(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * W;
    setActive(Math.min(last, Math.max(0, Math.round(((at - PAD) / (W - PAD * 2)) * last))));
  }

  // The data can shrink on a refresh while a point is selected.
  const i = Math.min(active ?? last, last);
  const ago = last - i;
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`} width="100%" role="img" style={{ display: "block", touchAction: "pan-y" }}
        aria-label={`${label}, last ${points.length} trading days: from ${money(points[0]!)} to ${money(points[last]!)}`}
        onPointerMove={track} onPointerDown={track} onPointerLeave={() => setActive(null)}
      >
        <path d={`${line}L${x(last)} ${H}L${x(0)} ${H}Z`} fill="var(--accent)" opacity="0.1" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {active !== null && <line x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="var(--muted)" strokeWidth="1" />}
        <circle cx={x(i)} cy={y(points[i]!)} r="4" fill="var(--accent)" stroke="var(--card)" strokeWidth="2" />
      </svg>
      <div className="muted" style={{ fontSize: 12, minHeight: 18 }} aria-hidden>
        {active === null ? (
          "Last three months"
        ) : (
          <>
            <strong style={{ color: "var(--text)" }}>{money(points[i]!)}</strong>{" "}
            {ago === 0 ? "latest" : `${ago} trading day${ago === 1 ? "" : "s"} ago`}
          </>
        )}
      </div>
    </div>
  );
}
