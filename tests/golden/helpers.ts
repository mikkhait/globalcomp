/** Golden-test helpers: run real data/ component chains on a gross amount (major units). */
import { join } from "node:path";
import type { LocationId } from "../../src/data/ids";
import { loadDataset } from "../../src/data/load";
import { compute, runComponents } from "../../src/engine/compute";
import "../../src/engine/index";
import { addMinor, toMajor, toMinor, type Minor } from "../../src/engine/money";
import type { EmployerSize, Line } from "../../src/engine/types";

export const ds = loadDataset(join(import.meta.dirname, "../../data"));

export function run(components: string[], grossMajor: number, date: string, employerSize: EmployerSize = "established") {
  const r = runComponents(ds, components, toMinor(grossMajor), date, employerSize);
  const all: Line[] = [...r.lines.incomeTax, ...r.lines.social, ...r.lines.employer];
  /** Major-unit amount of the line with this id; throws if absent (a missing line is a bug, not a zero). */
  const amt = (id: string): number => {
    const l = all.find((x) => x.id === id);
    if (!l) throw new Error(`no line "${id}"; have: ${all.map((x) => x.id).join(", ")}`);
    return toMajor(l.amount);
  };
  const has = (id: string) => all.some((x) => x.id === id);
  const sumMajor = (lines: Line[]) => toMajor(addMinor(...lines.map((l) => l.amount)));
  return {
    ...r,
    amt,
    has,
    employeeTotal: sumMajor([...r.lines.incomeTax, ...r.lines.social]),
    employerTotal: sumMajor(r.lines.employer),
    taxable: r.lines.taxable === undefined ? undefined : toMajor(r.lines.taxable),
  };
}

/**
 * Plain engineer L4 through the whole compute() pipeline with a bonus, at a custom base pay (major units). Only for
 * locations whose band currency is their tax currency (everything but ua), so no FX enters the expected numbers.
 * The bonus is a percentage of base pay, added to annual gross before any tax component runs (design spec section 5).
 */
export function withBonus(location: LocationId, baseMajor: number, bonusPct: number, date: string, employerSize: EmployerSize = "established") {
  return compute({ location, role: "engineer", level: "L4", model: "employee", gross: baseMajor, bonusPct, date, employerSize }, ds);
}

/** Hand-worked take-home in minor units: gross minus each deduction, every figure rounded to the minor unit first. */
export function netMinor(grossMajor: number, deductionsMajor: number[]): Minor {
  return (toMinor(grossMajor) - deductionsMajor.reduce((sum, d) => sum + toMinor(d), 0)) as Minor;
}
