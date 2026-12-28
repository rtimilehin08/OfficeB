"use client";

import { useState } from "react";
import type { ReportKind } from "@/lib/reports/kinds";
import styles from "./reports.module.css";

interface Props {
  reports: { kind: ReportKind; title: string; when: string; what: string }[];
  canSend: boolean;
}

interface Answer {
  sent?: boolean;
  reason?: string;
  subject?: string;
  html?: string;
}

async function call(url: string, init?: RequestInit): Promise<Answer> {
  try {
    return (await (await fetch(url, init)).json()) as Answer;
  } catch {
    return { reason: "That did not work. Check your connection and try again." };
  }
}

function EmailCard({ report, canSend }: { report: Props["reports"][number]; canSend: boolean }) {
  const [busy, setBusy] = useState<"preview" | "send" | null>(null);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);

  async function togglePreview() {
    if (preview) return setPreview(null);
    setBusy("preview");
    setMessage("");
    const a = await call(`/api/email?kind=${report.kind}`);
    if (a.html) setPreview({ subject: a.subject ?? report.title, html: a.html });
    else setMessage(a.reason ?? "The preview could not be loaded.");
    setBusy(null);
  }

  async function send() {
    setBusy("send");
    setMessage("");
    const a = await call("/api/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: report.kind }),
    });
    setMessage(a.sent ? "Sent. Check your Gmail inbox." : (a.reason ?? "The email was not sent."));
    setBusy(null);
  }

  return (
    <li className="card">
      <strong>{report.title}</strong>
      <div className="small-text">{report.when}</div>
      <div className="muted small-text">{report.what}</div>
      <div className={styles.buttons}>
        <button type="button" className={styles.button} onClick={togglePreview} disabled={busy !== null}>
          {busy === "preview" ? "Loading…" : preview ? "Hide preview" : "Preview"}
        </button>
        <button type="button" className={styles.button} onClick={send} disabled={busy !== null || !canSend}>
          {busy === "send" ? "Sending…" : "Email me this now"}
        </button>
      </div>
      <div role="status" className="small-text">
        {message}
      </div>
      {preview && (
        <>
          <div className="muted small-text">Subject: {preview.subject}. Links only work in the real email.</div>
          <iframe className={styles.preview} title={`${report.title} preview`} sandbox="" srcDoc={preview.html} />
        </>
      )}
    </li>
  );
}

export function EmailCards({ reports, canSend }: Props) {
  return (
    <ul className={styles.list}>
      {reports.map((r) => (
        <EmailCard key={r.kind} report={r} canSend={canSend} />
      ))}
    </ul>
  );
}
