"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { fitHistory, MAX_CHARS } from "@/lib/agent/messages";
import type { ChatMessage } from "@/lib/contracts";
import styles from "./Chat.module.css";

type Entry = ChatMessage & { by?: "ai" | "rules" };

interface Props {
  starters: string[];
  /** Shown under answers made without the AI. */
  basicNote?: string;
}

export function Chat({ starters, basicNote = "Basic answers. Add a free Gemini key for full chat." }: Props) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [entries, pending, error]);

  async function ask(history: Entry[]) {
    setEntries(history);
    setPending(true);
    setError(null);
    let problem = "Could not get an answer. Check your connection and try again.";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: fitHistory(history) }),
        signal: AbortSignal.timeout(65_000),
      });
      const data = (await res.json().catch(() => null)) as { text?: string; by?: "ai" | "rules"; error?: string } | null;
      if (res.ok && data?.text) {
        setEntries([...history, { role: "assistant", text: data.text, by: data.by }]);
        setPending(false);
        return;
      }
      if (data?.error) problem = data.error;
    } catch {
      // Falls through to the message above.
    }
    setError(problem);
    setPending(false);
  }

  function send(text: string) {
    const question = text.trim();
    if (!question || pending) return;
    setDraft("");
    // An unanswered question before this one is dropped, so the chat keeps taking turns.
    const history = entries.at(-1)?.role === "user" ? entries.slice(0, -1) : entries;
    void ask([...history, { role: "user", text: question }]);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }

  return (
    <div className={`card ${styles.chat}`}>
      <div className={styles.log} ref={log} role="log" aria-live="polite" aria-label="Chat with your agent" tabIndex={0}>
        {entries.length === 0 && <p className="muted">Ask about your holdings, or tap a question to start.</p>}
        {entries.map((m, i) => (
          <div key={i} className={m.role === "user" ? styles.mine : styles.theirs}>
            <span className={styles.who}>{m.role === "user" ? "You" : "Agent"}</span>
            <div className={styles.text}>{m.text}</div>
            {m.by === "rules" && <div className={styles.basic}>{basicNote}</div>}
          </div>
        ))}
        {pending && <p className="muted">Checking your portfolio. This can take up to a minute.</p>}
        {error && (
          <div className="notice error">
            <div>{error}</div>
            <button type="button" className={styles.starter} onClick={() => void ask(entries)}>
              Try again
            </button>
          </div>
        )}
      </div>

      <div className={styles.starters}>
        {starters.map((s) => (
          <button key={s} type="button" className={styles.starter} disabled={pending} onClick={() => send(s)}>
            {s}
          </button>
        ))}
      </div>

      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <textarea
          className={styles.input}
          aria-label="Your question"
          placeholder="Type a question"
          rows={2}
          maxLength={MAX_CHARS}
          enterKeyHint="send"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className={styles.send} disabled={pending || !draft.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
