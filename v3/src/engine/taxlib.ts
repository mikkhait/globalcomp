/** Small tax-shape helpers shared by jurisdictions. All money is Minor. */
import { mulRate, toMinor, type Minor } from "./money";
import type { Bracket } from "./primitives";

/** YAML brackets (major units, cumulative upTo, final null) -> engine brackets. */
export function bracketsFromYaml(b: { upTo: number | null; rate: number }[]): Bracket[] {
  if (b.length === 0 || b.at(-1)!.upTo !== null) throw new RangeError("bracketsFromYaml: last bracket must have upTo: null");
  return b.map(({ upTo, rate }) => ({ upTo: upTo === null ? null : toMinor(upTo), rate }));
}

/** rate × the part of `base` between `lower` and `upper` (null = no upper bound). */
export function band(base: Minor, lower: Minor, upper: Minor | null, rate: number): Minor {
  const top = upper === null ? base : Math.min(base, upper);
  return top > lower ? mulRate((top - lower) as Minor, rate) : (0 as Minor);
}

/** Linear reduction of `amount` from `start` (full) to `end` (`reduceTo`) as `income` rises. */
export function taper(amount: Minor, income: Minor, start: Minor, end: Minor, reduceTo: Minor): Minor {
  if (income <= start) return amount;
  if (income >= end) return reduceTo;
  const reduced = amount - ((amount - reduceTo) * (income - start)) / (end - start);
  return Math.round(reduced) as Minor;
}
