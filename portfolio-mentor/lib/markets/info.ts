export interface MarketInfo {
  /** Yahoo symbol */
  symbol: string;
  name: string;
  /** What it is, in a few plain words. */
  about: string;
  prefix?: string;
  decimals: number;
}

export const INDEXES: MarketInfo[] = [
  { symbol: "^GSPC", name: "S&P 500", about: "The 500 or so biggest US companies", decimals: 0 },
  { symbol: "^NDX", name: "Nasdaq 100", about: "100 large US companies, mostly technology", decimals: 0 },
  { symbol: "^FTSE", name: "FTSE 100", about: "The 100 biggest companies on the London market", decimals: 0 },
  { symbol: "^FTMC", name: "FTSE 250", about: "The next 250 UK companies, closer to the UK economy", decimals: 0 },
  { symbol: "^VIX", name: "VIX", about: "How bumpy investors expect US shares to be. Higher means more worry", decimals: 1 },
  { symbol: "GBPUSD=X", name: "Pound in dollars", about: "What £1 buys. When it rises, your US shares are worth less in pounds", prefix: "$", decimals: 3 },
  { symbol: "GC=F", name: "Gold", about: "US dollars an ounce. Often bought when people feel nervous", prefix: "$", decimals: 0 },
  { symbol: "BZ=F", name: "Oil (Brent)", about: "US dollars a barrel. Affects fuel costs and inflation (rising prices)", prefix: "$", decimals: 1 },
];

// Each fund holds the big US companies in one sector, so its price stands in for the sector.
export const SECTOR_FUNDS: { symbol: string; name: string }[] = [
  { symbol: "XLK", name: "Technology" },
  { symbol: "XLF", name: "Banks and finance" },
  { symbol: "XLV", name: "Healthcare" },
  { symbol: "XLE", name: "Oil and gas" },
  { symbol: "XLI", name: "Industry and transport" },
  { symbol: "XLY", name: "Shopping and leisure" },
  { symbol: "XLP", name: "Everyday essentials" },
  { symbol: "XLU", name: "Power and water" },
  { symbol: "XLB", name: "Raw materials" },
  { symbol: "XLRE", name: "Property" },
  { symbol: "XLC", name: "Media and communications" },
];
