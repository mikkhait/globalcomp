export function money(major: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(major);
  } catch {
    return `${major.toFixed(0)} ${currency}`;
  }
}

export function pct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

/** Like `money` but keeps cents, for figures a person typed in (an override of 850.5 must not read as 851). */
export function moneyPrecise(major: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: Number.isInteger(major) ? 0 : 2, maximumFractionDigits: 2 }).format(major);
  } catch {
    return `${major} ${currency}`;
  }
}
