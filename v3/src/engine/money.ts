/**
 * Money inside the engine is integer minor units (cents, grosz, kopiyka).
 * Major units exist only at the edges: YAML data and display.
 */
export type Minor = number & { readonly __minor: unique symbol };

/** Round half away from zero. The epsilon nudge absorbs IEEE-754 error such as 1.005*100 = 100.4999… */
function roundHalfAway(x: number): number {
  const r = Math.round(Math.abs(x) * (1 + Number.EPSILON * 4));
  return (x < 0 ? -r : r) + 0; // + 0 normalises -0
}

export function toMinor(major: number): Minor {
  if (!Number.isFinite(major)) throw new RangeError(`toMinor: non-finite amount ${major}`);
  return roundHalfAway(major * 100) as Minor;
}

export function toMajor(m: Minor): number {
  return m / 100;
}

export function addMinor(...xs: Minor[]): Minor {
  let total = 0;
  for (const x of xs) total += x;
  return total as Minor;
}

export function mulRate(m: Minor, rate: number): Minor {
  return roundHalfAway(m * rate) as Minor;
}

/** Convert between currencies quoted as USD per one unit. */
export function convert(m: Minor, fromUsdPerUnit: number, toUsdPerUnit: number): Minor {
  return roundHalfAway((m * fromUsdPerUnit) / toUsdPerUnit) as Minor;
}
