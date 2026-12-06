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
