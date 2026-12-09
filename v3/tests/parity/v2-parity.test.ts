/**
 * v3 on flat-rate rules must reproduce v2.11.0's own CalculationUtils for every
 * location × role × level × band point — the rewrite changes math only when Plan 2 says so.
 */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compensationData } from "../../../data.js";
import { CalculationUtils } from "../../../js/utils/calculationUtils.js";
import { LEVEL_IDS, LOCATION_IDS, ROLE_IDS, type LocationId } from "../../src/data/ids";
import { compute, loadDataset } from "../../src/engine/index";
import { addMinor, convert, toMajor, toMinor } from "../../src/engine/money";
import type { BandPoint } from "../../src/engine/types";

const v2 = compensationData as any;
const ds = loadDataset(join(import.meta.dirname, "../../data"));

const V2_KEY: Record<LocationId, string> = {
  "us-ca": "usa", "us-ny": "usa", "us-tx": "usa", "us-wa": "usa",
  uk: "uk", de: "germany", es: "spain", pl: "poland", lt: "lithuania", sk: "slovakia", "ca-bc": "canada", ua: "ukraine",
};
const POINTS: BandPoint[] = ["p25", "p50", "p75"];

const FLAT_RATE_LOCATIONS = LOCATION_IDS.filter((id) => !ds.locations.get(id)!.taxComponents);

describe("v2.11.0 parity (flat-rate)", () => {
  it("matches v2 net pay, employer contributions and overhead for every location still on flat-rate rules", () => {
    let cases = 0;
    for (const location of FLAT_RATE_LOCATIONS) {
      const key = V2_KEY[location];
      const empRates = v2.costOfLiving[key].taxRates;
      const erRates = v2.companyOverhead.countrySpecific[key];
      const currency = ds.locations.get(location)!.currency;
      const expectedOverhead =
        currency === "USD" ? 10200 : toMajor(convert(toMinor(10200), 1, ds.fx.usdPerUnit[currency]!));

      for (const role of ROLE_IDS) {
        for (const level of LEVEL_IDS) {
          for (const bandPoint of POINTS) {
            const r = compute({ location, role, level, bandPoint, model: "employee", date: "2026-12-05" }, ds);
            const v2Band = v2.countries[key].roles[role][level];
            const pointMajor = { p25: v2Band.min, p50: Math.round((v2Band.min + v2Band.max) / 2), p75: v2Band.max }[bandPoint];
            const bandCurrency = ds.bands.get(`${role}/${location}`)!.currency;
            const usdPer = (c: string) => (c === "USD" ? 1 : ds.fx.usdPerUnit[c]!);
            expect(r.gross, `${location}/${role}/${level}/${bandPoint} gross`).toBe(
              convert(toMinor(pointMajor), usdPer(bandCurrency), usdPer(currency)),
            );
            if (bandCurrency !== currency) expect(r.fxUsed.pairs[`${bandCurrency}→${currency}`]).toBeDefined();
            const grossMajor = toMajor(r.gross);
            const v2Take = CalculationUtils.calculateTakeHome(grossMajor, empRates);
            const v2Over = CalculationUtils.calculateTotalOverhead(grossMajor, { ...erRates, fixedOverhead: 850 });
            const label = `${location}/${role}/${level}/${bandPoint}`;

            expect(Math.abs(toMajor(r.employee.net) - v2Take.net), label).toBeLessThanOrEqual(0.02);
            expect(Math.abs(toMajor(addMinor(...r.employer.contributions.map((l) => l.amount))) - v2Over.variable), label).toBeLessThanOrEqual(0.02);
            expect(toMajor(r.employer.overhead.amount), label).toBe(expectedOverhead);
            expect(r.rulesUsed[0]!.source.verified, label).toBe(false);
            cases++;
          }
        }
      }
    }
    expect(FLAT_RATE_LOCATIONS).toEqual(["de", "es", "pl", "lt", "sk", "ua"]);
    expect(cases).toBe(450);
  });
});
