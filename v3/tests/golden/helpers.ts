/** Golden-test helpers: run real data/ component chains on a gross amount (major units). */
import { join } from "node:path";
import { loadDataset } from "../../src/data/load";
import { runComponents } from "../../src/engine/compute";
import "../../src/engine/index";
import { addMinor, toMajor, toMinor } from "../../src/engine/money";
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
