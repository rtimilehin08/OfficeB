// One entry per feature section. The menu and the placeholder pages read from here.

export type IconName = "home" | "news" | "agent" | "compare" | "markets" | "calendar" | "report" | "more";

export interface Section {
  href: string;
  label: string;
  icon: IconName;
  /** Shown in the phone tab bar. The rest sit under "More". */
  primary: boolean;
  ready: boolean;
  summary: string;
  plans: string[];
}

export const SECTIONS: Section[] = [
  {
    href: "/",
    label: "Overview",
    icon: "home",
    primary: true,
    ready: true,
    summary: "Your ISA value, unrealised profit or loss, cash and holdings.",
    plans: [],
  },
  {
    href: "/news",
    label: "News",
    icon: "news",
    primary: true,
    ready: false,
    summary: "Bullish and bearish news for each of your holdings, in plain words.",
    plans: [
      "Daily and weekly news for every stock you own",
      "Each story tagged bullish or bearish, with a one-line reason",
      "Geopolitics and economy news linked to your holdings, explained simply",
      "A morning email with the same digest",
    ],
  },
  {
    href: "/agent",
    label: "Agent",
    icon: "agent",
    primary: true,
    ready: false,
    summary: "Your portfolio agent: alerts and suggested actions, plus a chat to ask it why.",
    plans: [
      "Checks your holdings a few times a day",
      "Flags big price moves, valuation changes and insider or super investor buying",
      "Suggests buy, hold or trim, with the reason",
      "Emails you alerts and lets you chat with it here",
    ],
  },
  {
    href: "/compare",
    label: "Compare",
    icon: "compare",
    primary: true,
    ready: false,
    summary: "Compare any two stocks, or a holding against its rivals, in simple terms.",
    plans: [
      "Side-by-side price, valuation, growth and debt",
      "Cheaper alternatives to stocks you own",
      "A chat to ask follow-up questions",
    ],
  },
  {
    href: "/markets",
    label: "Markets",
    icon: "markets",
    primary: false,
    ready: false,
    summary: "Market trend tracker and the Fear and Greed index.",
    plans: [
      "Fear and Greed index with what it means for you",
      "Main indexes and sector trends",
      "Where money is moving between sectors",
    ],
  },
  {
    href: "/earnings",
    label: "Earnings",
    icon: "calendar",
    primary: false,
    ready: false,
    summary: "Upcoming earnings dates for your holdings.",
    plans: [
      "Earnings calendar for every stock you own",
      "Results versus expectations after each report",
      "Dates added to your Google Calendar",
    ],
  },
  {
    href: "/reports",
    label: "Reports",
    icon: "report",
    primary: false,
    ready: false,
    summary: "Your monthly portfolio report and new stock picks.",
    plans: [
      "Full monthly breakdown of your portfolio",
      "Three new stock picks from different sectors",
      "Sent to your Gmail in the morning on the 1st",
    ],
  },
];

export function sectionFor(href: string): Section {
  const s = SECTIONS.find((x) => x.href === href);
  if (!s) throw new Error(`Unknown section ${href}`);
  return s;
}
