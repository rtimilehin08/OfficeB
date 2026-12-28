import { Trading212Error } from "@/lib/trading212";

/** Shown when the holdings can't be loaded, which every section needs first. */
export function PortfolioError({ title, error }: { title: string; error: unknown }) {
  return (
    <>
      <header className="page-head">
        <h1>{title}</h1>
      </header>
      <div className="notice error">
        {error instanceof Trading212Error ? error.message : "Could not reach Trading 212. Try again soon."}
      </div>
    </>
  );
}
