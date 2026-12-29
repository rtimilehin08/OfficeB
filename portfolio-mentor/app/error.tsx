"use client";

/** Shown if a page fails in a way its own checks did not expect. The menu keeps working. */
export default function PageError({ reset }: { reset: () => void }) {
  return (
    <div className="notice error" role="alert">
      <p style={{ marginTop: 0 }}>This page did not load. Your account is not affected.</p>
      <button type="button" onClick={reset}>Try again</button>
    </div>
  );
}
