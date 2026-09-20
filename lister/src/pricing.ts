export interface PricingRules {
  markupPercent: number;
  fixedFee: number;
  min: number;
  roundTo99: boolean;
}

/**
 * eBay price from a source price.
 *
 *   price = source * (1 + markup%) + fixedFee, floored at `min`,
 *   then optionally nudged to the nearest x.99 (never below the un-rounded value - 0.01).
 */
export function computePrice(sourcePrice: number, rules: PricingRules): number {
  if (!Number.isFinite(sourcePrice) || sourcePrice < 0) {
    throw new Error(`Invalid source price: ${sourcePrice}`);
  }
  let price = sourcePrice * (1 + rules.markupPercent / 100) + rules.fixedFee;
  price = Math.max(price, rules.min);
  if (rules.roundTo99) price = roundTo99(price);
  return round2(price);
}

/** 12.34 -> 12.99, 12.99 -> 12.99, 13.00 -> 13.99 (always rounds up, never down). */
export function roundTo99(value: number): number {
  const whole = Math.floor(value);
  const candidate = whole + 0.99;
  return round2(candidate >= value ? candidate : candidate + 1);
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** eBay wants prices as strings with two decimals. */
export function formatPrice(value: number): string {
  return value.toFixed(2);
}
