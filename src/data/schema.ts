/**
 * Schemas for every data file. Amounts in data are MAJOR units; the engine converts at its boundary.
 */
import { z } from "zod";
import { isIsoDate } from "../engine/effective";
import { CONTRACTOR_MODEL_IDS, LEVEL_IDS, LOCATION_IDS, ROLE_IDS } from "./ids";

const IsoDate = z.string().refine(isIsoDate, { message: "expected a real YYYY-MM-DD date" });
const Currency = z.string().regex(/^[A-Z]{3}$/, "expected an ISO-4217 code");
const Rate = z.number().min(0).max(1);
const Amount = z.number().nonnegative();
const PositiveAmount = z.number().positive();

export const SourceSchema = z.object({
  name: z.string().min(1),
  url: z.url().optional(),
  asOf: IsoDate,
  verified: z.boolean(),
  sample: z.string().optional(),
});

export const LocationSchema = z.object({
  id: z.enum(LOCATION_IDS),
  name: z.string().min(1),
  country: z.string().regex(/^[A-Z]{2}$/),
  subdivision: z.string().optional(),
  currency: Currency,
  costOfLiving: z.object({
    index: PositiveAmount,
    rent: z.object({ min: Amount, max: Amount }),
    meal: Amount,
    transport: Amount,
    utilities: Amount,
    source: SourceSchema,
  }),
  overhead: z.object({ monthly: Amount, currency: Currency, source: SourceSchema }),
  notes: z.string().optional(),
  /** Tax components run in order (e.g. ["us-federal", "us-ca"]). Absent = flat-rate rule set in tax/<loc>/. */
  taxComponents: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(1).optional(),
  /**
   * Contractor employment models available here (b2b, fop), each with its own tax component chain. The invoice
   * is the company's whole cost; the chain computes the contractor's own taxes and contributions.
   */
  models: z
    .partialRecord(z.enum(CONTRACTOR_MODEL_IDS), z.object({ taxComponents: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(1) }))
    .optional(),
});

const DatedFields = { effectiveFrom: IsoDate, effectiveTo: IsoDate.optional() };

export const FlatRateRulesSchema = z.object({
  kind: z.literal("flat-rate"),
  location: z.enum(LOCATION_IDS),
  ...DatedFields,
  employee: z.object({ incomeTax: Rate, socialSecurity: Rate, other: Rate }),
  employer: z.object({ employerTax: Rate, workersComp: Rate, otherFees: Rate, description: z.string().optional() }),
  source: SourceSchema,
});

/** Location-level rule sets (tax/<loc>/*.yaml). */
export const TaxRuleSetSchema = z.discriminatedUnion("kind", [FlatRateRulesSchema]);

/**
 * Component rule sets (tax/components/<component>/<effectiveFrom>.yaml).
 * `params` is validated by the jurisdiction that owns `kind` (see engine/registry + data:check).
 */
export const ComponentRuleSetSchema = z.object({
  component: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.string().min(1),
  ...DatedFields,
  /** When a successor rule set is due; using these rules on/after it marks the result stale. */
  expectedNextFrom: IsoDate.optional(),
  source: SourceSchema,
  notes: z.string().optional(),
  params: z.record(z.string(), z.unknown()),
});

const BandPointsSchema = z.object({ p25: PositiveAmount, p50: PositiveAmount, p75: PositiveAmount });

export const BandSetSchema = z.object({
  role: z.enum(ROLE_IDS),
  location: z.enum(LOCATION_IDS),
  currency: Currency,
  levels: z.record(z.enum(LEVEL_IDS), BandPointsSchema),
  confidence: z.enum(["high", "medium", "low", "unverified"]),
  sources: z.array(SourceSchema).min(1),
  levelMapping: z.string().optional(),
});

export const FxSnapshotSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  usdPerUnit: z.record(Currency, z.number().positive()),
  sources: z.array(SourceSchema).min(1),
});

const Titled = z.looseObject({ title: z.string() });
export const LevelsContentSchema = z.record(z.string(), Titled);
export const RolesContentSchema = z.record(z.string(), z.record(z.string(), Titled));

export type Source = z.infer<typeof SourceSchema>;
export type Location = z.infer<typeof LocationSchema>;
export type FlatRateRules = z.infer<typeof FlatRateRulesSchema>;
export type TaxRuleSet = z.infer<typeof TaxRuleSetSchema>;
export type ComponentRuleSet = z.infer<typeof ComponentRuleSetSchema>;
export type BandSet = z.infer<typeof BandSetSchema>;
export type FxSnapshot = z.infer<typeof FxSnapshotSchema>;
export interface Content {
  levels: z.infer<typeof LevelsContentSchema>;
  roles: z.infer<typeof RolesContentSchema>;
}
