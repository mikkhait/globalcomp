/** FX quotes are USD per one unit of `currency`. */
export function toUsd(major: number, currency: string, usdPerUnit: Record<string, number>): number {
  if (currency === "USD") return major;
  const per = usdPerUnit[currency];
  if (per === undefined || !(per > 0)) throw new Error(`no FX for ${currency}`);
  return major * per;
}
