import { LEVEL_IDS, ROLE_IDS, type BandKey, type LocationId } from "../data/ids";
import type { Dataset } from "../data/load";
import type { Source } from "../data/schema";
import { isIsoDate, NoRulesInForceError, selectInForce } from "./effective";
import { addMinor, convert, mulRate, toMinor, type Minor } from "./money";
import { getJurisdiction } from "./registry";
import { ScenarioError, type Line, type Result, type Scenario } from "./types";

const sum = (lines: Line[]): Minor => addMinor(...lines.map((l) => l.amount));

export function compute(s: Scenario, ds: Dataset): Result {
  // 1. Validate
  const location = ds.locations.get(s.location as LocationId);
  if (!location) throw new ScenarioError("UNKNOWN_LOCATION", `"${s.location}" is not in the dataset`);
  if (!(ROLE_IDS as readonly string[]).includes(s.role)) throw new ScenarioError("UNKNOWN_ROLE", `"${s.role}"`);
  if (!(LEVEL_IDS as readonly string[]).includes(s.level)) throw new ScenarioError("UNKNOWN_LEVEL", `"${s.level}"`);
  if (s.model !== "employee") throw new ScenarioError("UNSUPPORTED_MODEL", `employment model "${s.model}" is not modelled yet`);
  if (s.bandPoint !== undefined && !(["p25", "p50", "p75"] as const).includes(s.bandPoint)) {
    throw new ScenarioError("BAD_BAND_POINT", `bandPoint must be p25, p50 or p75, got "${s.bandPoint}"`);
  }
  if (typeof s.date !== "string" || !isIsoDate(s.date)) throw new ScenarioError("BAD_DATE", `"${s.date}" is not YYYY-MM-DD`);
  if (s.gross !== undefined && !(Number.isFinite(s.gross) && s.gross > 0)) {
    throw new ScenarioError("BAD_GROSS", `gross must be a positive number, got ${s.gross}`);
  }
  const bonusPct = s.bonusPct ?? 0;
  if (!(Number.isFinite(bonusPct) && bonusPct >= 0 && bonusPct <= 1000)) {
    throw new ScenarioError("BAD_BONUS", `bonusPct must be 0–1000, got ${s.bonusPct}`);
  }
  if (s.overheadMonthly !== undefined && !(Number.isFinite(s.overheadMonthly) && s.overheadMonthly >= 0)) {
    throw new ScenarioError("BAD_OVERHEAD", `overheadMonthly must be a non-negative number, got ${s.overheadMonthly}`);
  }
  const band = ds.bands.get(`${s.role}/${s.location}` as BandKey);
  if (!band) throw new ScenarioError("UNKNOWN_ROLE", `no band for ${s.role} in ${s.location}`);

  // FX: USD per unit; USD is implicit 1.
  const pairs: Record<string, number> = {};
  const usdPer = (c: string) => (c === "USD" ? 1 : ds.fx.usdPerUnit[c]!);
  const toLocal = (m: Minor, from: string): Minor => {
    if (from === location.currency) return m;
    pairs[`${from}→${location.currency}`] = usdPer(from) / usdPer(location.currency);
    return convert(m, usdPer(from), usdPer(location.currency));
  };

  // 2–4. Base pay -> location currency -> plus bonus
  const point = s.gross === undefined ? (s.bandPoint ?? "p50") : "custom";
  const baseMajor = point === "custom" ? s.gross! : band.levels[s.level][point];
  const base = toLocal(toMinor(baseMajor), band.currency);
  if (base <= 0) throw new ScenarioError("BAD_GROSS", `gross ${baseMajor} rounds to zero in ${location.currency}`);
  const gross = addMinor(base, mulRate(base, bonusPct / 100));

  // 5–6. Rules in force -> jurisdiction lines
  let rules;
  try {
    rules = selectInForce(ds.rules.get(location.id) ?? [], s.date);
  } catch (e) {
    if (e instanceof NoRulesInForceError) throw new ScenarioError("NO_RULES", `no tax rules for ${location.id} on ${s.date}`);
    throw e;
  }
  const lines = getJurisdiction(rules.kind).employee(gross, rules);

  // 7. Overhead
  const overrideSource: Source = { name: "user override", asOf: s.date, verified: false };
  const monthly = s.overheadMonthly ?? location.overhead.monthly;
  const overhead: Line = {
    id: "overhead",
    label: "Overhead (equipment, software, workspace)",
    amount: toLocal((toMinor(monthly) * 12) as Minor, location.overhead.currency),
    source: s.overheadMonthly === undefined ? location.overhead.source : overrideSource,
  };

  // 8. Totals
  const net = (gross - sum(lines.incomeTax) - sum(lines.social)) as Minor;
  return {
    currency: location.currency,
    gross,
    band: { ...band, point },
    employee: { incomeTax: lines.incomeTax, social: lines.social, net, effectiveRate: (gross - net) / gross },
    employer: { contributions: lines.employer, overhead, totalCost: addMinor(gross, sum(lines.employer), overhead.amount) },
    fxUsed: { month: ds.fx.month, pairs },
    rulesUsed: [{ location: location.id, kind: rules.kind, effectiveFrom: rules.effectiveFrom, source: rules.source }],
  };
}
