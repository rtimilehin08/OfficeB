// Normal trading hours, in each market's own time, so clock changes are handled by Intl.
const MARKETS = [
  { name: "US market", zone: "America/New_York", open: 9 * 60 + 30, close: 16 * 60 },
  { name: "London market", zone: "Europe/London", open: 8 * 60, close: 16 * 60 + 30 },
];

export interface MarketStatus {
  name: string;
  open: boolean;
  text: string;
}

function localClock(now: Date, zone: string): { weekday: boolean; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { weekday: !["Sat", "Sun"].includes(get("weekday")), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

function ukTime(now: Date, minutesAhead: number): string {
  return new Date(now.getTime() + minutesAhead * 60_000).toLocaleTimeString("en-GB", {
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/London",
  });
}

/** Bank holidays are not tracked. */
export function marketStatus(now: Date): MarketStatus[] {
  return MARKETS.map(({ name, zone, open, close }) => {
    const { weekday, minutes } = localClock(now, zone);
    if (weekday && minutes >= open && minutes < close) {
      const early = minutes - open < 30 ? ". Prices often jump around in the first half hour" : "";
      return { name, open: true, text: `Open until ${ukTime(now, close - minutes)} UK time${early}` };
    }
    const text = weekday && minutes < open ? `Closed. Opens at ${ukTime(now, open - minutes)} UK time` : "Closed until the next weekday";
    return { name, open: false, text };
  });
}
