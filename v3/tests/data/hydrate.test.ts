import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compileData } from "../../src/data/compile";
import { hydrateDataset } from "../../src/data/hydrate";
import { loadDataset } from "../../src/data/load";
import { compute } from "../../src/engine/index";
import { toMajor } from "../../src/engine/money";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "../../data");

describe("hydrateDataset", () => {
  it("gives the same UK L2 engineer result as loadDataset", () => {
    const fromYaml = loadDataset(DATA);
    const fromJson = hydrateDataset(compileData(DATA));
    const scenario = {
      location: "uk" as const,
      role: "engineer" as const,
      level: "L2" as const,
      model: "employee" as const,
      date: "2026-12-06",
    };
    const a = compute(scenario, fromYaml);
    const b = compute(scenario, fromJson);
    expect(toMajor(b.employee.net)).toBe(toMajor(a.employee.net));
    expect(toMajor(b.employer.totalCost)).toBe(toMajor(a.employer.totalCost));
    expect(b.currency).toBe("GBP");
  });
});
