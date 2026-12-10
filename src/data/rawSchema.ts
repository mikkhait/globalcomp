/**
 * Schema for raw extracts that publish summary percentiles instead of
 * individual observations (e.g. BLS OEWS). Observation extracts are the
 * original band-build format and are described in scripts/band-build.ts.
 */
import { z } from "zod";
import { isIsoDate } from "../engine/effective";
import { LOCATION_IDS, ROLE_IDS } from "./ids";
import { SourceSchema } from "./schema";

const Wage = z.number().int().positive();

export const PercentilePointsSchema = z
  .object({ p10: Wage, p25: Wage, p50: Wage, p75: Wage, p90: Wage })
  .refine((p) => p.p10 <= p.p25 && p.p25 <= p.p50 && p.p50 <= p.p75 && p.p75 <= p.p90, {
    message: "percentiles must be non-decreasing: p10 <= p25 <= p50 <= p75 <= p90",
  });

export const PercentileExtractSchema = z
  .object({
    kind: z.literal("percentiles"),
    source: SourceSchema,
    role: z.enum(ROLE_IDS),
    location: z.enum(LOCATION_IDS),
    currency: z.string().regex(/^[A-Z]{3}$/),
    /** The statistical occupation the published numbers describe, and how close it is to the role. */
    occupation: z.object({
      system: z.string().min(1),
      code: z.string().min(1),
      title: z.string().min(1),
      /** direct = the occupation is the role; proxy = the nearest published occupation, not the role itself. */
      match: z.enum(["direct", "proxy"]),
      note: z.string().optional(),
    }),
    unit: z.literal("annual"),
    employment: z.number().int().positive(),
    points: PercentilePointsSchema,
    retrieval: z.object({
      method: z.string().min(1),
      seriesIds: z.array(z.string().min(1)).min(1),
      retrievedOn: z.string().refine(isIsoDate, { message: "expected a real YYYY-MM-DD date" }),
      /** Attribution the source's terms of use require next to any use of the data. */
      notice: z.string().min(1),
    }),
  })
  .refine((e) => !e.source.verified || e.source.url !== undefined, { message: "a verified source needs a url", path: ["source", "url"] });

export type PercentileExtract = z.infer<typeof PercentileExtractSchema>;
