import type { LevelId, LocationId, RoleId } from "../data/ids";
import type { BandSet, Source, TaxRuleSet } from "../data/schema";
import type { Minor } from "./money";

export type BandPoint = "p25" | "p50" | "p75";

export interface Scenario {
  location: LocationId;
  role: RoleId;
  level: LevelId;
  model: "employee";
  /** Default "p50". Ignored when `gross` is set. */
  bandPoint?: BandPoint;
  /** Custom base pay, major units, in the BAND currency. */
  gross?: number;
  /** ISO YYYY-MM-DD; selects the rules in force. */
  date: string;
  /** Percent of base pay, 0–1000. */
  bonusPct?: number;
  /** Override for monthly overhead, major units, in the location's overhead currency. */
  overheadMonthly?: number;
}

export interface Line {
  id: string;
  label: string;
  amount: Minor;
  source: Source;
}

export interface JurisdictionLines {
  incomeTax: Line[];
  social: Line[];
  employer: Line[];
}

export interface Jurisdiction<R extends TaxRuleSet = TaxRuleSet> {
  kind: R["kind"];
  employee(gross: Minor, rules: R): JurisdictionLines;
}

export interface Result {
  /** Location currency; every Minor below is in it. */
  currency: string;
  gross: Minor;
  band: BandSet & { point: BandPoint | "custom" };
  employee: { incomeTax: Line[]; social: Line[]; net: Minor; effectiveRate: number };
  employer: { contributions: Line[]; overhead: Line; totalCost: Minor };
  /** `pairs["USD→PLN"]` = units of PLN per one USD actually applied. */
  fxUsed: { month: string; pairs: Record<string, number> };
  rulesUsed: { location: LocationId; kind: string; effectiveFrom: string; source: Source }[];
}

export type ScenarioErrorCode =
  | "UNKNOWN_LOCATION"
  | "UNKNOWN_ROLE"
  | "UNKNOWN_LEVEL"
  | "BAD_GROSS"
  | "BAD_BONUS"
  | "BAD_DATE"
  | "BAD_OVERHEAD"
  | "BAD_BAND_POINT"
  | "UNSUPPORTED_MODEL"
  | "NO_RULES"
  | "NO_JURISDICTION";

export class ScenarioError extends Error {
  constructor(
    public readonly code: ScenarioErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = "ScenarioError";
  }
}
