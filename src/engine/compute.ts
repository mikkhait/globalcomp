import { LEVEL_IDS, MODEL_IDS, ROLE_IDS, type BandKey, type LocationId } from "../data/ids";
import type { Dataset } from "../data/load";
import type { Source } from "../data/schema";
import { isIsoDate, NoRulesInForceError, selectInForce } from "./effective";
import { addMinor, convert, mulRate, toMinor, type Minor } from "./money";
import { getJurisdiction } from "./registry";
import {
  ScenarioError,
  type EmployerSize,
  type JurisdictionContext,
  type JurisdictionLines,
  type NotModelled,
  type Line,
  type Result,
  type Scenario,
} from "./types";

const sum = (lines: Line[]): Minor => addMinor(...lines.map((l) => l.amount));

function inForceOrThrow<T extends { effectiveFrom: string; effectiveTo?: string }>(list: T[], date: string, what: string): T {
  try {
    return selectInForce(list, date);
  } catch (e) {
    if (e instanceof NoRulesInForceError) throw new ScenarioError("NO_RULES", `no ${what} rules on ${date}`);
    throw e;
  }
}

/** Run a chain of tax components on `gross` (location currency). Exported for golden tests. */
export function runComponents(
  ds: Dataset,
  components: string[],
  gross: Minor,
  date: string,
  employerSize: EmployerSize = "established",
): { lines: JurisdictionLines & { notModelled: NotModelled[] }; rulesUsed: Omit<Result["rulesUsed"][number], "location">[]; stale: Result["stale"] } {
  const lines: JurisdictionLines & { notModelled: NotModelled[] } = { incomeTax: [], social: [], employer: [], notModelled: [] };
  const rulesUsed: Omit<Result["rulesUsed"][number], "location">[] = [];
  const stale: Result["stale"] = [];
  for (const component of components) {
    const rs = inForceOrThrow(ds.componentRules.get(component) ?? [], date, `${component} tax`);
    const j = getJurisdiction(rs.kind);
    const parsed = j.params ? j.params.safeParse(rs.params) : { success: true as const, data: rs.params };
    if (!parsed.success) {
      throw new ScenarioError("BAD_RULES", `${component} ${rs.effectiveFrom}: ${parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
    }
    const ctx: JurisdictionContext = { date, employerSize, prior: lines };
    const out = j.employee(gross, { kind: rs.kind, effectiveFrom: rs.effectiveFrom, source: rs.source, params: parsed.data }, ctx);
    lines.incomeTax.push(...out.incomeTax);
    lines.social.push(...out.social);
    lines.employer.push(...out.employer);
    lines.notModelled.push(...(out.notModelled ?? []));
    if (out.taxable !== undefined) lines.taxable = out.taxable;
    rulesUsed.push({ component, kind: rs.kind, effectiveFrom: rs.effectiveFrom, source: rs.source });
    if (rs.expectedNextFrom && date >= rs.expectedNextFrom) stale.push({ component, effectiveFrom: rs.effectiveFrom, expectedNextFrom: rs.expectedNextFrom });
  }
  return { lines, rulesUsed, stale };
}

export function compute(s: Scenario, ds: Dataset): Result {
  // 1. Validate
  const location = ds.locations.get(s.location as LocationId);
  if (!location) throw new ScenarioError("UNKNOWN_LOCATION", `"${s.location}" is not in the dataset`);
  if (!(ROLE_IDS as readonly string[]).includes(s.role)) throw new ScenarioError("UNKNOWN_ROLE", `"${s.role}"`);
  if (!(LEVEL_IDS as readonly string[]).includes(s.level)) throw new ScenarioError("UNKNOWN_LEVEL", `"${s.level}"`);
  if (!(MODEL_IDS as readonly string[]).includes(s.model)) throw new ScenarioError("UNSUPPORTED_MODEL", `employment model "${s.model}" is not modelled`);
  const contractor = s.model === "employee" ? undefined : location.models?.[s.model];
  if (s.model !== "employee" && !contractor) throw new ScenarioError("UNSUPPORTED_MODEL", `"${s.model}" is not available in ${location.name}`);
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
  const employerSize = s.employerSize ?? "established";
  if (employerSize !== "established" && employerSize !== "small") {
    throw new ScenarioError("BAD_EMPLOYER_SIZE", `employerSize must be "small" or "established", got "${s.employerSize}"`);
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
  const lines: JurisdictionLines = { incomeTax: [], social: [], employer: [], notModelled: [] };
  const rulesUsed: Result["rulesUsed"] = [];
  const stale: Result["stale"] = [];
  const components = contractor ? contractor.taxComponents : location.taxComponents;
  if (components) {
    const run = runComponents(ds, components, gross, s.date, employerSize);
    Object.assign(lines, run.lines);
    stale.push(...run.stale);
    rulesUsed.push(...run.rulesUsed.map((u) => ({ location: location.id, ...u })));
  } else {
    const rules = inForceOrThrow(ds.rules.get(location.id) ?? [], s.date, `${location.id} tax`);
    const out = getJurisdiction(rules.kind).employee(gross, rules as any, { date: s.date, employerSize, prior: lines });
    lines.incomeTax.push(...out.incomeTax);
    lines.social.push(...out.social);
    lines.employer.push(...out.employer);
    rulesUsed.push({ location: location.id, kind: rules.kind, effectiveFrom: rules.effectiveFrom, source: rules.source });
  }

  // 7. Overhead
  const overrideSource: Source = { name: "user override", asOf: s.date, verified: false };
  const monthly = s.overheadMonthly ?? location.overhead.monthly;
  // A contractor's invoice is the company's whole cost (design spec section 5): they bring their own equipment.
  const overhead: Line = contractor
    ? { id: "overhead", label: "Overhead — none; the invoice is the whole cost", amount: 0 as Minor, source: { name: "design spec section 5 assumption — unverified", asOf: s.date, verified: false } }
    : {
        id: "overhead",
        label: "Overhead (equipment, software, workspace)",
        amount: toLocal((toMinor(monthly) * 12) as Minor, location.overhead.currency),
        source: s.overheadMonthly === undefined ? location.overhead.source : overrideSource,
      };

  // 8. Totals
  const net = (gross - sum(lines.incomeTax) - sum(lines.social)) as Minor;
  return {
    model: s.model,
    currency: location.currency,
    gross,
    band: { ...band, point },
    employee: { incomeTax: lines.incomeTax, social: lines.social, net, effectiveRate: (gross - net) / gross },
    employer: { contributions: lines.employer, overhead, totalCost: addMinor(gross, sum(lines.employer), overhead.amount) },
    fxUsed: { month: ds.fx.month, pairs },
    rulesUsed,
    stale,
    notModelled: lines.notModelled!,
  };
}
