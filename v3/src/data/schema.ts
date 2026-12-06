/**
 * Schemas for every data file. Amounts in data are MAJOR units; the engine converts at its boundary.
 */
import { z } from "zod";
import { isIsoDate } from "../engine/effective";
import { LEVEL_IDS, LOCATION_IDS, ROLE_IDS } from "./ids";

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
});

const DatedFields = { effectiveFrom: IsoDate, effectiveTo: IsoDate.optional() };

export const LegacyFlatRulesSchema = z.object({
  kind: z.literal("legacy-flat"),
  location: z.enum(LOCATION_IDS),
  ...DatedFields,
  employee: z.object({ incomeTax: Rate, socialSecurity: Rate, other: Rate }),
  employer: z.object({ employerTax: Rate, workersComp: Rate, otherFees: Rate, description: z.string().optional() }),
  source: SourceSchema,
});

/** Discriminated on `kind`. Plan 2 adds real jurisdiction kinds here. */
export const TaxRuleSetSchema = z.discriminatedUnion("kind", [LegacyFlatRulesSchema]);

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
export type LegacyFlatRules = z.infer<typeof LegacyFlatRulesSchema>;
export type TaxRuleSet = z.infer<typeof TaxRuleSetSchema>;
export type BandSet = z.infer<typeof BandSetSchema>;
export type FxSnapshot = z.infer<typeof FxSnapshotSchema>;
export interface Content {
  levels: z.infer<typeof LevelsContentSchema>;
  roles: z.infer<typeof RolesContentSchema>;
}
