/**
 * Effective-dated rules. Dates are ISO `YYYY-MM-DD` strings compared lexically —
 * never `new Date("2027-01-01")`, which is UTC midnight and still Dec 31 in PST.
 */
export interface Dated {
  effectiveFrom: string;
  /** Exclusive end. Usually omitted: a newer rule supersedes an older one. */
  effectiveTo?: string;
}

export class NoRulesInForceError extends Error {
  constructor(public readonly date: string) {
    super(`No rules in force on ${date}`);
    this.name = "NoRulesInForceError";
  }
}

export function selectInForce<T extends Dated>(items: readonly T[], date: string): T {
  let best: T | undefined;
  for (const item of items) {
    const inForce = item.effectiveFrom <= date && (item.effectiveTo === undefined || date < item.effectiveTo);
    if (inForce && (best === undefined || item.effectiveFrom > best.effectiveFrom)) best = item;
  }
  if (best === undefined) throw new NoRulesInForceError(date);
  return best;
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

export function todayLocal(now: Date = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]!;
  return d <= days;
}
