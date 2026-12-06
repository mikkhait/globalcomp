import { mulRate, type Minor } from "./money";

/** One tax bracket. `upTo` is the cumulative upper bound; the last bracket has `upTo: null`. */
export interface Bracket {
  upTo: Minor | null;
  rate: number;
}

/** Progressive tax: each slice of `base` is taxed at its bracket's rate, rounded once per slice. */
export function applyBrackets(base: Minor, brackets: Bracket[]): Minor {
  let total = 0;
  let lower = 0;
  for (const { upTo, rate } of brackets) {
    const upper = upTo ?? Infinity;
    const slice = Math.min(base, upper) - lower;
    if (slice > 0) total += mulRate(slice as Minor, rate);
    if (base <= upper) break;
    lower = upper;
  }
  return total as Minor;
}

/** Flat-rate contribution on the base, limited to `ceiling` when given. */
export function cappedContribution(base: Minor, rate: number, ceiling?: Minor): Minor {
  const capped = ceiling === undefined ? base : (Math.min(base, ceiling) as Minor);
  return mulRate(capped, rate);
}
