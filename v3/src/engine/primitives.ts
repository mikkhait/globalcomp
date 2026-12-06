import { mulRate, type Minor } from "./money";

/** One tax bracket. `upTo` is the cumulative upper bound; the last bracket has `upTo: null`. */
export interface Bracket {
  upTo: Minor | null;
  rate: number;
}

/** Progressive tax: each slice of `base` is taxed at its bracket's rate, rounded once per slice. */
export function applyBrackets(base: Minor, brackets: Bracket[]): Minor {
  brackets.forEach(({ upTo }, i) => {
    if (upTo === null && i !== brackets.length - 1) throw new RangeError("applyBrackets: only the last bracket may be open-ended");
    const prev = brackets[i - 1]?.upTo;
    if (upTo !== null && prev != null && upTo <= prev) throw new RangeError("applyBrackets: bracket bounds must increase");
  });
  const last = brackets.at(-1)?.upTo;
  if (last != null && base > last) {
    throw new RangeError(`applyBrackets: base ${base} exceeds the last bracket bound ${last}; add an open-ended bracket`);
  }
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
