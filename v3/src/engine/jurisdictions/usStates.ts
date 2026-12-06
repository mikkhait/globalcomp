/** Shared building blocks for US state components. */
import { z } from "zod";
import { toMinor, type Minor } from "../money";
import { cappedContribution } from "../primitives";
import type { Line, NotModelled } from "../types";

/** A flat rate on wages, optionally capped at `wageBase` (null/absent = uncapped). */
export const CappedRate = z.object({ rate: z.number().min(0).max(1), wageBase: z.number().positive().nullable().optional() });
export type CappedRate = z.infer<typeof CappedRate>;

export function capped(gross: Minor, c: CappedRate): Minor {
  return cappedContribution(gross, c.rate, c.wageBase ? toMinor(c.wageBase) : undefined);
}

export function lineMaker(source: Line["source"]) {
  return (id: string, label: string, amount: Minor): Line => ({ id, label, amount, source });
}

/** Workers' compensation where the state publishes no rate (private insurance / elective coverage). */
export function workersCompNotModelled(id: string, state: string, reason: string): NotModelled {
  return { id, label: `${state} workers' compensation insurance`, reason };
}
