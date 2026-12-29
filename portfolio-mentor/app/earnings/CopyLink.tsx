"use client";

import { useState } from "react";
import styles from "./earnings.module.css";

export function CopyLink({ url }: { url: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Copied");
    } catch {
      setStatus("Could not copy. Select the link and copy it yourself.");
    }
  }
  return (
    <div className={styles.copy}>
      <input readOnly value={url} aria-label="Your private calendar link" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" onClick={copy}>Copy link</button>
      <span role="status" className="small-text">{status}</span>
    </div>
  );
}
