import type { DataSource } from "@/lib/contracts";

/** The strip under a page title: says when data is made up and lists anything missing. */
export function Notes({ source, notes = [] }: { source: DataSource; notes?: string[] }) {
  if (source !== "sample" && notes.length === 0) return null;
  return (
    <div className="notice">
      {source === "sample" && <div>Showing made-up sample data. Add your Trading 212 key to see your own stocks.</div>}
      {notes.map((n) => (
        <div key={n}>{n}</div>
      ))}
    </div>
  );
}
