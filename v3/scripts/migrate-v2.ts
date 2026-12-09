/**
 * One-shot migration: v2.11.0 data.js -> v3 YAML under v3/data.
 * Deterministic: re-running produces byte-identical files.
 * Ignores v2 `salaryRanges` (dead data, never read by the v2 UI).
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { stringify } from "yaml";
import { compensationData } from "../../data.js";
import { LEVEL_IDS, type LocationId } from "../src/data/ids";

const v2 = compensationData as any;
const OUT = join(import.meta.dirname, "../data");

const EARLIER_ESTIMATE = { name: "earlier estimate — unverified", asOf: "2026-12-01", verified: false };

interface LocationMeta {
  v2: string;
  name: string;
  country: string;
  subdivision?: string;
  currency: string;
}

const LOCATIONS: Record<LocationId, LocationMeta> = {
  "us-ca": { v2: "usa", name: "United States — California", country: "US", subdivision: "CA", currency: "USD" },
  "us-ny": { v2: "usa", name: "United States — New York", country: "US", subdivision: "NY", currency: "USD" },
  "us-tx": { v2: "usa", name: "United States — Texas", country: "US", subdivision: "TX", currency: "USD" },
  "us-wa": { v2: "usa", name: "United States — Washington", country: "US", subdivision: "WA", currency: "USD" },
  uk: { v2: "uk", name: "United Kingdom", country: "GB", currency: "GBP" },
  de: { v2: "germany", name: "Germany", country: "DE", currency: "EUR" },
  es: { v2: "spain", name: "Spain", country: "ES", currency: "EUR" },
  pl: { v2: "poland", name: "Poland", country: "PL", currency: "PLN" },
  lt: { v2: "lithuania", name: "Lithuania", country: "LT", currency: "EUR" },
  sk: { v2: "slovakia", name: "Slovakia", country: "SK", currency: "EUR" },
  "ca-bc": { v2: "canada", name: "Canada — British Columbia", country: "CA", subdivision: "BC", currency: "CAD" },
  ua: { v2: "ukraine", name: "Ukraine", country: "UA", currency: "UAH" },
};

/**
 * Locations that run real tax components (Plan 2a). They get `taxComponents` and no flat-rate rule set.
 * Component rule sets live in data/tax/components/ — hand-written and sourced, never generated here.
 */
const TAX_COMPONENTS: Partial<Record<LocationId, string[]>> = {
  "us-ca": ["us-federal", "us-ca"],
  "us-ny": ["us-federal", "us-ny"],
  "us-tx": ["us-federal", "us-tx"],
  "us-wa": ["us-federal", "us-wa"],
  "ca-bc": ["ca-federal", "ca-bc"],
  uk: ["uk"],
};

const usdPerUnit: Record<string, number> = Object.fromEntries(
  Object.entries(v2.exchangeRates as Record<string, number>).filter(([c]) => c !== "USD"),
);

function write(rel: string, doc: unknown): void {
  const path = join(OUT, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, stringify(doc, { lineWidth: 0, aliasDuplicateObjects: false }));
}

/** v2 cost-of-living amounts are in the v2 display currency; convert to the v3 location currency. */
function colAmount(amount: number, fromCurrency: string, toCurrency: string): number {
  if (fromCurrency === toCurrency) return amount;
  const from = fromCurrency === "USD" ? 1 : usdPerUnit[fromCurrency]!;
  const to = toCurrency === "USD" ? 1 : usdPerUnit[toCurrency]!;
  return Math.round((amount * from) / to);
}

// Remove only what this script generates; data/tax/components/ is hand-maintained.
for (const sub of ["locations", "bands", "fx", "content"]) rmSync(join(OUT, sub), { recursive: true, force: true });
for (const id of Object.keys(LOCATIONS)) rmSync(join(OUT, "tax", id), { recursive: true, force: true });

for (const [id, meta] of Object.entries(LOCATIONS) as [LocationId, LocationMeta][]) {
  const country = v2.countries[meta.v2];
  const col = v2.costOfLiving[meta.v2];
  const overhead = v2.companyOverhead.countrySpecific[meta.v2];
  const v2Currency: string = v2.countryToCurrency[meta.v2];
  const c = (n: number) => colAmount(n, v2Currency, meta.currency);

  write(`locations/${id}.yaml`, {
    id,
    name: meta.name,
    country: meta.country,
    ...(meta.subdivision ? { subdivision: meta.subdivision } : {}),
    currency: meta.currency,
    costOfLiving: {
      index: col.index,
      rent: { min: c(col.rent.min), max: c(col.rent.max) },
      meal: c(col.details.meal),
      transport: c(col.details.transport),
      utilities: c(col.details.utilities),
      source: EARLIER_ESTIMATE,
    },
    overhead: { monthly: v2.companyOverhead.fixedCosts.baseAmount, currency: "USD", source: EARLIER_ESTIMATE },
    ...(country.notes ? { notes: country.notes } : {}),
    ...(TAX_COMPONENTS[id] ? { taxComponents: TAX_COMPONENTS[id] } : {}),
  });

  if (!TAX_COMPONENTS[id]) write(`tax/${id}/flat-rate.yaml`, {
    kind: "flat-rate",
    location: id,
    effectiveFrom: "2000-01-01",
    employee: {
      incomeTax: col.taxRates.incomeTax,
      socialSecurity: col.taxRates.socialSecurity,
      other: col.taxRates.other,
    },
    employer: {
      employerTax: overhead.employerTax,
      workersComp: overhead.workersComp,
      otherFees: overhead.otherFees,
      ...(overhead.description ? { description: overhead.description } : {}),
    },
    source: EARLIER_ESTIMATE,
  });

  for (const [role, levels] of Object.entries(country.roles as Record<string, Record<string, { min: number; max: number }>>)) {
    const sources: object[] = [EARLIER_ESTIMATE];
    const djinni = country.sources?.djinni;
    if (djinni) {
      sources.push({ name: "Djinni salaries (v2 reference)", url: djinni.url, asOf: "2025-11-01", verified: false, sample: djinni.window });
    }
    write(`bands/${role}/${id}.yaml`, {
      role,
      location: id,
      currency: country.currency,
      confidence: "unverified",
      sources,
      levels: Object.fromEntries(
        LEVEL_IDS.map((l) => {
          const { min, max } = levels[l]!;
          return [l, { p25: min, p50: Math.round((min + max) / 2), p75: max }];
        }),
      ),
    });
  }
}

write("fx/2026-12.yaml", {
  month: "2026-12",
  usdPerUnit,
  sources: [
    {
      name: "Frankfurter API (ECB reference rates) — EUR, GBP, CAD, PLN",
      url: "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,CAD,PLN",
      asOf: "2026-12-01",
      verified: true,
    },
    {
      name: "National Bank of Ukraine — UAH",
      url: "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=USD&json",
      asOf: "2026-12-02",
      verified: true,
    },
  ],
});

write("content/levels.yaml", v2.levels);

const ROLE_KEY: Record<string, string> = { productManager: "pm" };
write(
  "content/roles.yaml",
  Object.fromEntries(
    Object.entries(v2.roleDefinitions as Record<string, Record<string, unknown>>).map(([role, byLevel]) => [
      ROLE_KEY[role] ?? role,
      Object.fromEntries(Object.entries(byLevel).map(([l, def]) => [l.toUpperCase(), def])),
    ]),
  ),
);

console.log(`migrated v2 ${v2.releaseNotes[0].version} -> ${OUT}`);
