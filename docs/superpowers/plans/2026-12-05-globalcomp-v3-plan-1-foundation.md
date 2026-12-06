# GlobalComp v3 — Plan 1: Foundation (data + engine core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tested v3 data layer and calculation engine that reproduces v2.11.0's numbers exactly for all 12 locations, so later plans can swap in real tax rules and real bands one location at a time.

**Architecture:** A self-contained `v3/` workspace in the existing repo (v2 at the root stays live and untouched). v2's `data.js` is migrated once into schema-validated YAML with legacy provenance. A pure TypeScript engine computes cost and take-home from a scenario. Each location's tax rules are effective-dated rule sets dispatched by `kind`. This plan ships exactly one kind, `legacy-flat`, which is v2's flat-rate math, and proves parity against v2's own `CalculationUtils`.

**Tech Stack:** Node 26, npm, TypeScript (strict) ^7.0.2, Vitest ^5.1.2, zod ^4.6.7, yaml ^2.9.1, tsx ^4.23.15, fast-check ^4.11.0. No UI in this plan. If TypeScript 7 breaks Vitest or tsx, pin the newest TypeScript that works and note it in the commit.

**Spec:** `docs/superpowers/specs/2026-12-05-globalcomp-v3-design.md`

### Where this plan sits

| Plan | Scope (spec phase) | Depends on |
|---|---|---|
| **1 — Foundation (this)** | Workspace, schema, migration, engine core, `legacy-flat`, CI checks (phases 1 + engine core of 2) | — |
| 2 — Jurisdictions | Real `employee` rule kinds for all 12 locations, golden tests, CRA 2027 (phase 2) | 1 |
| 3 — Fair-pay bands | Public-data band build, confidence labels (phase 3) | 1 |
| 4 — UI | Role cost, Compare, About; v2 URL compatibility (phase 4) | 1 (2 and 3 for real numbers) |
| 5 — Deploy + cutover | WIF auth, PR preview revisions, prod deploy, Dockerfile serving `dist/` (phase 0 + cutover) | 4; needs Michael's GCP login |
| 6 — Contractor + FX automation | PL B2B, UA FOP, generic contractor, FX Action, freshness checks, retire cron (phases 5–6) | 2 |

Plans 2 and 3 can run in parallel once this plan lands.

## Global Constraints

- v2 files at the repo root are read-only in this plan. The only v2 import allowed is from tests and the migration script (`../data.js`, `../js/utils/calculationUtils.js`).
- All v3 code lives under `v3/`. Commands run from `v3/` unless stated.
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, ES modules only.
- Money inside the engine is **integer minor units** (`Minor`, cents/grosz/kopiyka). YAML holds **major units**; conversion happens only in the loader. No float sums of money in the engine.
- Dates are ISO `YYYY-MM-DD` **strings** compared lexically. The engine never constructs a `Date` from a calendar date (`new Date('2027-01-01')` is UTC midnight, which is still Dec 31 in PST).
- Every data value or block carries `source: {name, url?, asOf, verified}`. Migrated values: `{name: "legacy v2.11.0 — unverified", asOf: "2026-12-01", verified: false}`.
- The 12 location ids, verbatim: `us-ca us-ny us-tx us-wa uk de es pl lt sk ca-on ua`.
- Role ids: `engineer dataEngineer devOpsEngineer pm designer`. Level ids: `L2 L3 L4 L5 L6`.
- FX convention as in v2: **USD per one unit** of currency.

## Review Focus

1. **Scenario date on a rule boundary.** `date: "2027-01-01"` must select the 2027 rule set, and `"2026-12-31"` the 2026 one, regardless of machine timezone. Owned by Task 3.
2. **Band currency differs from tax currency.** Ukraine bands are USD and its location currency is UAH. Gross must convert once at the latest FX, and the output must state the FX used. Owned by Task 6.
3. **Bad user inputs.** Custom gross ≤ 0, NaN, or non-finite; bonus % < 0 or > 1000; unknown location, role or level. Each must raise `ScenarioError` with a code, never return NaN. Owned by Task 6.
4. **Missing FX for a currency in use.** This must fail at load time with the currency named, not produce NaN at compute time. Owned by Task 4.
5. **Known bad legacy data.** UK L5 < L4 for `dataEngineer` and `designer` (live v2 bug). Loading must succeed with a reported warning for unverified bands, and the same inversion must be a hard error for verified bands. Owned by Task 4.

---

### Task 1: Workspace scaffold

**Files:**
- Create: `v3/package.json`, `v3/tsconfig.json`, `v3/vitest.config.ts`, `v3/.gitignore`, `v3/tests/smoke.test.ts`
- Modify: root `.gcloudignore` (append `v3/` and `docs/` so the v2 deploy never ships them)

**Interfaces:**
- Produces: npm scripts `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `migrate` (`tsx scripts/migrate-v2.ts`), `data:check` (`tsx scripts/compile-data.ts --check`), `data:build` (`tsx scripts/compile-data.ts`).

- [ ] **Step 1:** Write `tests/smoke.test.ts`, which asserts `1 + 1 === 2` and that `import('../../data.js')` resolves with `compensationData.releaseNotes[0].version === "2.11.0"`.
- [ ] **Step 2:** Run `npm install && npm test`. Expected: PASS for 2 tests.
- [ ] **Step 3:** Run `npm run typecheck`. Expected: exit 0.
- [ ] **Step 4:** Commit: `chore(v3): scaffold workspace`.

`.gitignore`: `node_modules/`, `dist/`, `src/generated/`.

---

### Task 2: Money and tax primitives

**Files:**
- Create: `v3/src/engine/money.ts`, `v3/src/engine/primitives.ts`
- Test: `v3/tests/engine/money.test.ts`, `v3/tests/engine/primitives.test.ts`

**Interfaces:**
- Produces:
  - `type Minor = number & { readonly __minor: unique symbol }`
  - `toMinor(major: number): Minor` rounds half away from zero to an integer and throws `RangeError` on non-finite input
  - `toMajor(m: Minor): number`
  - `addMinor(...xs: Minor[]): Minor`
  - `mulRate(m: Minor, rate: number): Minor` rounds half away from zero
  - `convert(m: Minor, fromUsdPerUnit: number, toUsdPerUnit: number): Minor` rounds half away from zero
  - `interface Bracket { upTo: Minor | null; rate: number }` (cumulative upper bounds, last `null`)
  - `applyBrackets(base: Minor, brackets: Bracket[]): Minor`
  - `cappedContribution(base: Minor, rate: number, ceiling?: Minor): Minor`

- [ ] **Step 1:** Write the failing tests, with these exact cases:
  - `toMinor(1234.565) === 123457` and `toMinor(-0.005) === -1`. `toMinor(NaN)` throws `RangeError`.
  - `mulRate(toMinor(100000), 0.0765) === toMinor(7650)`.
  - `convert(toMinor(1000), 1.0907, 1) === toMinor(1090.70)` (EUR→USD).
  - `applyBrackets(toMinor(60000), [{upTo: toMinor(12570), rate: 0}, {upTo: toMinor(50270), rate: 0.2}, {upTo: null, rate: 0.4}]) === toMinor(11432)`. Zero base gives 0. A base exactly on a bound charges nothing at the next rate.
  - `cappedContribution(toMinor(200000), 0.062, toMinor(176100)) === toMinor(10918.20)`. With no ceiling, the rate applies to the full base.
  - Property test (fast-check): `applyBrackets` is non-decreasing in `base` for any non-decreasing bracket list with rates in [0, 1].
- [ ] **Step 2:** Run `npm test -- engine/`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement in the two files with the signatures above. `applyBrackets` rounds once per bracket slice.
- [ ] **Step 4:** Run `npm test -- engine/`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v3): money and bracket primitives`.

---

### Task 3: Effective-dated rule selection

**Files:**
- Create: `v3/src/engine/effective.ts`
- Test: `v3/tests/engine/effective.test.ts`

**Interfaces:**
- Produces:
  - `interface Dated { effectiveFrom: string; effectiveTo?: string }`
  - `selectInForce<T extends Dated>(items: readonly T[], date: string): T`. In force means `effectiveFrom <= date` and (`effectiveTo` absent or `date < effectiveTo`). Among those in force, the latest `effectiveFrom` wins, so a newer rule supersedes an older one without needing `effectiveTo`.
  - `class NoRulesInForceError extends Error { date: string }`
  - `todayLocal(now?: Date): string` returns `YYYY-MM-DD` built from local `getFullYear/getMonth/getDate`.
  - `isIsoDate(s: string): boolean`

- [ ] **Step 1:** Write the failing tests with two items, `{effectiveFrom: "2026-01-01", tag: "2026"}` and `{effectiveFrom: "2027-01-01", tag: "2027"}`:
  - `"2026-12-31"` → 2026, `"2027-01-01"` → 2027, `"2031-06-01"` → 2027.
  - `"2025-12-31"` throws `NoRulesInForceError`.
  - An item with `effectiveTo: "2026-07-01"` is not selected for `"2026-07-01"`.
  - `todayLocal(new Date(2026, 11, 31, 23, 30))` → `"2026-12-31"`, built with the local-time constructor.
  - `isIsoDate("2026-02-30") === false` and `isIsoDate("02.12.2026") === false`.
- [ ] **Step 2:** Run `npm test -- effective`. Expected: FAIL.
- [ ] **Step 3:** Implement in `effective.ts`.
- [ ] **Step 4:** Run `npm test -- effective`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v3): effective-dated rule selection`.

---

### Task 4: Data schema and loader

**Files:**
- Create: `v3/src/data/schema.ts`, `v3/src/data/load.ts`, `v3/src/data/ids.ts`
- Test: `v3/tests/data/load.test.ts`, fixtures under `v3/tests/fixtures/data-min/` (location `pl` with currency PLN, one role `engineer` whose band is in **USD**, one `legacy-flat` tax file, one FX file with PLN 0.2455; valid) plus broken variants built in-test by copying the fixture to a temp dir and editing one file

**Interfaces:**
- Consumes: `Minor`, `toMinor` (Task 2); `isIsoDate`, `Dated` (Task 3).
- Produces:
  - `ids.ts`: `LOCATION_IDS`, `ROLE_IDS` and `LEVEL_IDS` as `const` tuples (values from Global Constraints), plus types `LocationId`, `RoleId` and `LevelId`.
  - `schema.ts`: zod schemas plus inferred types:
    - `Source` = `{name: string; url?: string; asOf: IsoDate; verified: boolean; sample?: string}`
    - `Location` = `{id; name; country: string (ISO-2); subdivision?: string; currency: string (ISO-4217); costOfLiving: {index; rent: {min; max}; meal; transport; utilities; source}; overhead: {monthly: number; currency: string; source}; notes?: string}`
    - `TaxRuleSet`: a discriminated union on `kind`. This plan defines only `LegacyFlatRules` = `Dated & {kind: "legacy-flat"; location; employee: {incomeTax; socialSecurity; other}; employer: {employerTax; workersComp; otherFees; description?}; source}`, with rates in [0, 1]. Plan 2 adds kinds here.
    - `BandSet` = `{role; location; currency; levels: Record<LevelId, {p25; p50; p75}>; confidence: "high" | "medium" | "low" | "unverified"; sources: Source[] (min 1); levelMapping?: string}`
    - `FxSnapshot` = `{month: "YYYY-MM"; usdPerUnit: Record<string, number>; sources: Source[]}`. `USD` is implicit at 1.
    - `Content` is the levels and role definitions, schema `passthrough()`.
  - `load.ts`:
    - `interface Dataset { locations: Map<LocationId, Location>; rules: Map<LocationId, TaxRuleSet[]>; bands: Map<\`${RoleId}/${LocationId}\`, BandSet>; fx: FxSnapshot /* latest month */; content: Content; warnings: string[] }`
    - `loadDataset(dir: string, opts?: { requireComplete?: boolean /* default true */ }): Dataset` reads `locations/*.yaml`, `tax/<loc>/*.yaml`, `bands/<role>/<loc>.yaml`, `fx/*.yaml` and `content/*.yaml`.
    - `class DataError extends Error { file: string }`

Cross-file checks in `loadDataset`. Each failure throws `DataError` naming the file:
1. If `requireComplete`: every id in `LOCATION_IDS` has a location file and at least one tax file. Always: every location file present has at least one tax file.
2. If `requireComplete`: every `ROLE_IDS` × `LOCATION_IDS` has a band file. Always: every band file present has all 5 levels.
3. Every currency used by a location, band or overhead has an FX rate in the latest snapshot. The error message names the missing currency.
4. In each band, `p25 <= p50 <= p75`.
5. Level monotonicity, comparing `p50` of each level to the level below. If the band is `confidence: "unverified"`, this pushes a warning `"<role>/<loc>: L5 p50 below L4"`. Otherwise it throws.
6. No two rule sets for one location share an `effectiveFrom`.

- [ ] **Step 1:** Write the failing tests:
  - The valid fixture loads with `{requireComplete: false}` and `warnings.length === 0`. The same fixture with default options throws `DataError` naming a missing location.
  - With the fixture's only FX rate removed, the load throws `DataError` whose message contains `"PLN"` (the fixture uses PLN).
  - A verified band with L5 p50 < L4 p50 throws. The same band with `confidence: unverified` loads with exactly 1 warning.
  - A band with `p25 > p50` throws.
  - With two FX files `2026-10.yaml` and `2026-12.yaml`, `dataset.fx.month === "2026-12"`.
- [ ] **Step 2:** Run `npm test -- data/`. Expected: FAIL.
- [ ] **Step 3:** Implement `ids.ts`, `schema.ts` and `load.ts`.
- [ ] **Step 4:** Run `npm test -- data/`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v3): data schema and validated loader`.

---

### Task 5: One-shot migration from v2

**Files:**
- Create: `v3/scripts/migrate-v2.ts`, then commit its output under `v3/data/`
- Test: `v3/tests/data/migration.test.ts`

**Interfaces:**
- Consumes: the schemas (Task 4), `loadDataset` (Task 4), v2 `compensationData` from `../data.js`.
- Produces: `v3/data/` with 12 location files, 12 `tax/<loc>/legacy.yaml`, 60 band files, `fx/2026-12.yaml` and `content/{levels,roles}.yaml`.

Mapping, decided here:

| v2 key | v3 location(s) | location currency | band currency |
|---|---|---|---|
| usa | us-ca, us-ny, us-tx, us-wa (identical copies) | USD | USD |
| uk | uk | GBP | GBP |
| germany | de | EUR | EUR |
| spain | es | EUR | EUR |
| poland | pl | PLN | PLN |
| lithuania | lt | EUR | EUR |
| slovakia | sk | EUR | EUR |
| canada | ca-on | CAD | CAD |
| ukraine | ua | **UAH** | **USD** (v2 `countries.ukraine.currency`) |

- Bands: `p25 = min`, `p75 = max`, `p50 = round((min + max) / 2)`, `confidence: unverified`, `sources: [legacy source]`. Ukraine also keeps v2's Djinni reference as a second source with `verified: false`, `asOf: "2025-11-01"` and `sample` set to the v2 `window`. Source only `countries.*.roles`; ignore the dead `salaryRanges` entirely.
- Tax: `kind: legacy-flat`, `effectiveFrom: "2000-01-01"`. `employee` comes from `costOfLiving.<v2>.taxRates` (`other` keeps its name) and `employer` from `companyOverhead.countrySpecific.<v2>`.
- Location: `costOfLiving` comes from v2 `costOfLiving.<v2>` (amounts in the location currency, as v2 displays them). For Ukraine, v2's CoL amounts are USD; convert them to UAH at the migrated FX. `overhead: {monthly: 850, currency: USD}`, legacy source.
- FX: `month: "2026-12"`, `usdPerUnit` = v2 `exchangeRates` minus USD. Sources: Frankfurter/ECB `asOf: 2026-12-01` and NBU `asOf: 2026-12-02`, both `verified: true`, URLs taken from the cron prompt.
- Content: v2 `levels` → `levels.yaml`. v2 `roleDefinitions` → `roles.yaml` with `productManager` renamed to `pm` and level keys upper-cased (`l4` → `L4`).

- [ ] **Step 1:** Write the failing tests:
  - `loadDataset("data")` succeeds, and `warnings` equals exactly `["dataEngineer/uk: L5 p50 below L4", "designer/uk: L5 p50 below L4"]` (order-insensitive).
  - For every v2 country × role × level, the band matches: `p25 === v2.min`, `p75 === v2.max`, applied to each mapped location.
  - `bands.get("engineer/us-tx")` deep-equals `bands.get("engineer/us-ca")`, ignoring `location`.
  - `bands.get("pm/ua").currency === "USD"` and `locations.get("ua").currency === "UAH"`.
  - `content.roles.pm.L4.title` equals v2 `roleDefinitions.productManager.l4.title`.
  - Re-running `npm run migrate` produces no git diff (deterministic output, sorted keys).
- [ ] **Step 2:** Run `npm test -- migration`. Expected: FAIL (no `data/`).
- [ ] **Step 3:** Implement `migrate-v2.ts`, then run `npm run migrate`.
- [ ] **Step 4:** Run `npm test -- migration`, then run `npm run migrate && git status --porcelain v3/data`. Expected: PASS, and empty output.
- [ ] **Step 5:** Commit: `feat(v3): migrate v2.11.0 data with legacy provenance`.

---

### Task 6: Engine `compute` and jurisdiction registry

**Files:**
- Create: `v3/src/engine/types.ts`, `v3/src/engine/registry.ts`, `v3/src/engine/compute.ts`
- Test: `v3/tests/engine/compute.test.ts` (uses `tests/fixtures/data-min` plus a fixture jurisdiction registered in-test)

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `type BandPoint = "p25" | "p50" | "p75"`
  - `interface Scenario { location: LocationId; role: RoleId; level: LevelId; model: "employee"; bandPoint?: BandPoint /* default "p50" */; gross?: number /* major units in band currency; overrides bandPoint */; date: string; bonusPct?: number /* 0–1000 */; overheadMonthly?: number /* major units in overhead currency */ }`
  - `interface Line { id: string; label: string; amount: Minor; source: Source }`
  - `interface JurisdictionLines { incomeTax: Line[]; social: Line[]; employer: Line[] }`
  - `interface Jurisdiction<R extends TaxRuleSet = TaxRuleSet> { kind: R["kind"]; employee(gross: Minor, rules: R): JurisdictionLines }`
  - `registerJurisdiction(j: Jurisdiction): void`, `getJurisdiction(kind: string): Jurisdiction` (throws `ScenarioError("NO_JURISDICTION")`)
  - `interface Result { currency: string /* location currency; all Minor values below */; gross: Minor; band: BandSet & { point: BandPoint | "custom" }; employee: { incomeTax: Line[]; social: Line[]; net: Minor; effectiveRate: number }; employer: { contributions: Line[]; overhead: Line; totalCost: Minor }; fxUsed: { month: string; pairs: Record<string, number> }; rulesUsed: { location: LocationId; kind: string; effectiveFrom: string; source: Source }[] }`
  - `class ScenarioError extends Error { code: "UNKNOWN_LOCATION" | "UNKNOWN_ROLE" | "UNKNOWN_LEVEL" | "BAD_GROSS" | "BAD_BONUS" | "BAD_DATE" | "NO_RULES" | "NO_JURISDICTION" }`
  - `compute(s: Scenario, ds: Dataset): Result`

Pipeline, fixed:
1. Validate ids and `date` (`isIsoDate`). Validate `gross` (finite, > 0) and `bonusPct` (finite, 0–1000).
2. Take the base pay in band currency from `gross`, or else from `band.levels[level][bandPoint]`.
3. Convert to location currency once with `convert`, and record the pair in `fxUsed`.
4. `gross = base + mulRate(base, bonusPct / 100)`.
5. Select the rule set with `selectInForce`. `NoRulesInForceError` becomes `ScenarioError("NO_RULES")`.
6. Get the lines from `getJurisdiction(rules.kind).employee(gross, rules)`.
7. `overhead = convert(toMinor(overheadMonthly ?? location.overhead.monthly) * 12, …)` into the location currency.
8. `net = gross − Σ incomeTax − Σ social`. `totalCost = gross + Σ employer + overhead`. `effectiveRate = (gross − net) / gross`.

- [ ] **Step 1:** Write the failing tests. Load `data-min` with `{requireComplete: false}`, then replace the location's rules in memory with `{kind: "test-flat", effectiveFrom: "2026-01-01", location: "pl", source} as unknown as TaxRuleSet` and register a `test-flat` jurisdiction in the test (employee 10% income tax, employer 20%). YAML never contains `test-flat`.
  - p50 scenario: `net === gross * 0.9` and `totalCost === gross * 1.2 + overhead`, all as exact `Minor`.
  - `bonusPct: 10` raises `gross` by exactly 10% of base.
  - The fixture band is USD and the location is PLN at `usdPerUnit.PLN = 0.2455`: `gross === convert(base, 1, 0.2455)` and `fxUsed.pairs` has `USD→PLN`.
  - Each of `gross: 0`, `gross: -1`, `gross: NaN`, `bonusPct: -1`, `bonusPct: 1001`, `location: "xx"` and `date: "2026-13-01"` throws `ScenarioError` with the matching code.
  - A date before every rule's `effectiveFrom` throws `ScenarioError("NO_RULES")`.
  - Property test: for random valid gross, `net <= gross` and `totalCost >= gross`.
- [ ] **Step 2:** Run `npm test -- compute`. Expected: FAIL.
- [ ] **Step 3:** Implement `types.ts`, `registry.ts` and `compute.ts`.
- [ ] **Step 4:** Run `npm test -- compute`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v3): compute pipeline and jurisdiction registry`.

---

### Task 7: `legacy-flat` jurisdiction with v2 parity

**Files:**
- Create: `v3/src/engine/jurisdictions/legacyFlat.ts`, `v3/src/engine/index.ts` (registers built-in jurisdictions; re-exports `compute`, types, `loadDataset`)
- Test: `v3/tests/parity/v2-parity.test.ts`

**Interfaces:**
- Consumes: `Jurisdiction`, `LegacyFlatRules`, `mulRate`.
- Produces: `legacyFlat: Jurisdiction<LegacyFlatRules>`, whose line ids are `incomeTax`, `socialSecurity`, `other`, `employerTax`, `workersComp` and `otherFees`. Each line carries `rules.source`.

v2 semantics to reproduce (from `js/utils/calculationUtils.js`): employee deductions are `gross × rate` per line, with the summed rate clamped to ≤ 0.95. Employer variable cost is `gross × (employerTax + workersComp + otherFees)`. Fixed overhead is `monthly × 12`.

- [ ] **Step 1:** Write the failing parity test. For each of the 12 locations × 5 roles × 5 levels × {p25, p50, p75}, run `compute` with `date: "2026-12-05"` on `loadDataset("data")`. Compare against v2's `CalculationUtils.calculateTakeHome(grossMajor, rates)` and `calculateTotalOverhead(grossMajor, {...employerRates, fixedOverhead: 850})`, using the same v2 rates and `grossMajor = toMajor(result.gross)`:
  - `toMajor(result.employee.net)` is within 0.02 of v2 `net`. Three lines are each rounded to minor units, so the worst case is 0.015.
  - `toMajor(Σ result.employer.contributions)` is within 0.02 of v2 `variable`.
  - For `us-*`, `toMajor(result.employer.overhead.amount) === 10200`. For other locations it equals `convert(toMinor(10200), 1, usdPerUnit[currency])`.
  - Every `rulesUsed[0].source.verified === false`.
- [ ] **Step 2:** Run `npm test -- parity`. Expected: FAIL (`NO_JURISDICTION`).
- [ ] **Step 3:** Implement `legacyFlat.ts` and `index.ts`.
- [ ] **Step 4:** Run `npm test`. Expected: all suites PASS. The parity test reports 900 cases.
- [ ] **Step 5:** Commit: `feat(v3): legacy-flat jurisdiction with v2 parity`.

---

### Task 8: Compiled dataset and CI

**Files:**
- Create: `v3/scripts/compile-data.ts`, `.github/workflows/v3-ci.yml`
- Test: `v3/tests/data/compile.test.ts`

**Interfaces:**
- Consumes: `loadDataset`.
- Produces: `compileData(dir: string): CompiledDataset`, a JSON-serialisable form of `Dataset` with Maps turned into records and amounts kept as major units. The CLI writes `src/generated/dataset.json`. `--check` validates only and prints warnings. Both exit non-zero on `DataError`. Plan 4 imports the JSON.

- [ ] **Step 1:** Write the failing test. `compileData("data")` round-trips through `JSON.parse(JSON.stringify(...))` unchanged and has 12 locations and 60 bands. Running `tsx scripts/compile-data.ts --check` on a temp copy with one band file deleted exits with code 1, and its stderr names the missing `role/location`.
- [ ] **Step 2:** Run `npm test -- compile`. Expected: FAIL.
- [ ] **Step 3:** Implement `compile-data.ts`. In the workflow, trigger on `pull_request` and on `push` to `main` with path filters `v3/**` and `.github/workflows/v3-ci.yml`. Use Node 26 with `working-directory: v3`. Steps: `npm ci` → `npm run typecheck` → `npm run data:check` → `npm test`.
- [ ] **Step 4:** Run `npm run typecheck && npm run data:check && npm test` locally. Expected: exit 0. `data:check` prints exactly the 2 UK warnings.
- [ ] **Step 5:** Commit: `ci(v3): compiled dataset and CI checks`.
- [ ] **Step 6:** Push the branch and open a PR to `main` titled `v3 foundation: data + engine (no user-facing change)`. Expected: the `v3-ci` check is green on the PR. Do **not** merge. Michael reviews.

---

## Done when

- `npm test` is green, including 900 v2 parity cases.
- `data:check` reports exactly the two known UK level inversions.
- The CI check is green on the PR.
- The v2 site and its deploy are byte-for-byte unchanged, apart from `.gcloudignore` excluding `v3/` and `docs/`.
