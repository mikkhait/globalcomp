import type { ZodType } from "zod";
import type { LevelId, LocationId, ModelId, RoleId } from "../data/ids";
import type { BandSet, Source } from "../data/schema";
import type { Minor } from "./money";

export type BandPoint = "p25" | "p50" | "p75";
export type EmployerSize = "small" | "established";

export interface Scenario {
  location: LocationId;
  role: RoleId;
  level: LevelId;
  /**
   * "employee": statutory payroll. "b2b" (Poland) and "fop" (Ukraine): a contractor invoicing the company; the
   * invoice is the company's whole cost and the take-home is the contractor's after their own taxes.
   */
  model: ModelId;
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
  /**
   * "established" (default): payroll above small-employer exemptions (BC EHT 1.95%, NYC MCTMT top tier,
   * WA PFML employer share, UK apprenticeship levy). "small": those exemptions apply.
   */
  employerSize?: EmployerSize;
}

export interface Line {
  id: string;
  label: string;
  amount: Minor;
  source: Source;
}

export interface NotModelled {
  id: string;
  label: string;
  reason: string;
}

export interface JurisdictionLines {
  incomeTax: Line[];
  social: Line[];
  employer: Line[];
  notModelled?: NotModelled[];
  /** Taxable income this component computed, for later components (BC reads federal taxable). */
  taxable?: Minor;
}

export interface JurisdictionContext {
  date: string;
  employerSize: EmployerSize;
  /** Lines from earlier components, merged; `taxable` is the latest one set. */
  prior: JurisdictionLines;
}

/** A component rule set as handed to its jurisdiction, with `params` already validated. */
export interface RulesFor<P> {
  kind: string;
  effectiveFrom: string;
  source: Source;
  params: P;
}

export interface Jurisdiction<P = any> {
  kind: string;
  /** Schema for component `params`; absent for location-level kinds. */
  params?: ZodType<P>;
  employee(gross: Minor, rules: RulesFor<P>, ctx: JurisdictionContext): JurisdictionLines;
}

export interface Result {
  model: ModelId;
  /** Location currency; every Minor below is in it. */
  currency: string;
  gross: Minor;
  band: BandSet & { point: BandPoint | "custom" };
  employee: { incomeTax: Line[]; social: Line[]; net: Minor; effectiveRate: number };
  employer: { contributions: Line[]; overhead: Line; totalCost: Minor };
  /** `pairs["USD→PLN"]` = units of PLN per one USD actually applied. */
  fxUsed: { month: string; pairs: Record<string, number> };
  rulesUsed: { location: LocationId; component?: string; kind: string; effectiveFrom: string; source: Source }[];
  /** Components whose rules were used on/after the date a successor was due. */
  stale: { component: string; effectiveFrom: string; expectedNextFrom: string }[];
  /** Costs or deductions knowingly left out, with reasons. */
  notModelled: NotModelled[];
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
  | "BAD_EMPLOYER_SIZE"
  | "UNSUPPORTED_MODEL"
  | "MODEL_NOT_APPLICABLE"
  | "NO_RULES"
  | "NO_JURISDICTION"
  | "BAD_RULES";

export class ScenarioError extends Error {
  constructor(
    public readonly code: ScenarioErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = "ScenarioError";
  }
}
