export type ReportKind = "morning" | "afternoon" | "monthly";

/** Vercel's free plan runs each job at some point within the hour, in UTC, so UK times move with the clocks. */
export const REPORTS: { kind: ReportKind; title: string; when: string; what: string }[] = [
  {
    kind: "morning",
    title: "Morning digest",
    when: "Every day, between 6am and 7am in winter and 7am and 8am in summer.",
    what: "Your total, good and bad news for each holding, world news, anything urgent, and results due this week.",
  },
  {
    kind: "afternoon",
    title: "Afternoon alert",
    when: "Monday to Friday, between 3pm and 4pm in winter and 4pm and 5pm in summer. Only if something is urgent.",
    what: "Holdings that moved 5% or more today, and urgent suggestions from your agent. Quiet days send nothing.",
  },
  {
    kind: "monthly",
    title: "Monthly report",
    when: "On the 1st, between 7am and 8am in winter and 8am and 9am in summer.",
    what: "The full breakdown, market trends, suggestions, results due, and three stock ideas.",
  },
];

export function isReportKind(value: unknown): value is ReportKind {
  return REPORTS.some((r) => r.kind === value);
}
