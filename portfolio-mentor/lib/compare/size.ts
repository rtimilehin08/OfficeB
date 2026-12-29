import { formatMoney } from "../portfolio.ts";

/** 3_460_000 (millions) in USD becomes "US$3.46 trillion". Rounds first, so 999.9 million reads as 1 billion. */
export function companySize(millions: number, currency: string): string {
  const rounded = Number(millions.toPrecision(3));
  const [divisor, unit] = rounded >= 1e6 ? [1e6, "trillion"] : rounded >= 1e3 ? [1e3, "billion"] : [1, "million"];
  const amount = String(Number((rounded / divisor).toPrecision(3)));
  let symbol = "";
  try {
    symbol = formatMoney(0, currency).replace(/[\d.,p]+/g, "");
  } catch {
    // Not a currency code we know, so leave the symbol out.
  }
  return `${symbol}${amount} ${unit}`;
}
