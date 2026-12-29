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
    ready: true,
    summary: "Bullish and bearish news for each of your holdings, in plain words.",
    plans: [],
  },
  {
    href: "/agent",
    label: "Agent",
    icon: "agent",
    primary: true,
    ready: true,
    summary: "Your portfolio agent: suggested actions with reasons, plus a chat to ask it why.",
    plans: [],
  },
  {
    href: "/compare",
    label: "Compare",
    icon: "compare",
    primary: true,
    ready: true,
    summary: "Compare any two stocks, or a holding against its rivals, in simple terms.",
    plans: [],
  },
  {
    href: "/calendar",
    label: "Calendar",
    icon: "calendar",
    primary: false,
    ready: true,
    summary: "Big days for the economy and your companies, with what each one means for you.",
    plans: [],
  },
  {
    href: "/markets",
    label: "Markets",
    icon: "markets",
    primary: false,
    ready: true,
    summary: "Market trend tracker and the Fear and Greed index.",
    plans: [],
  },
  {
    href: "/earnings",
    label: "Earnings",
    icon: "calendar",
    primary: false,
    ready: true,
    summary: "Upcoming earnings dates for your holdings.",
    plans: [],
  },
  {
    href: "/reports",
    label: "Reports",
    icon: "report",
    primary: false,
    ready: true,
    summary: "Your monthly portfolio report and new stock picks.",
    plans: [],
  },
];

export function sectionFor(href: string): Section {
  const s = SECTIONS.find((x) => x.href === href);
  if (!s) throw new Error(`Unknown section ${href}`);
  return s;
}
