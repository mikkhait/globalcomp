# GlobalComp v3 — Plan 2a: Real tax rules for US (CA, NY, TX, WA), Canada (BC), UK

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat-rate `legacy-flat` rules with real, effective-dated, cap-accurate tax and payroll rules for 6 of the 12 locations (us-ca, us-ny, us-tx, us-wa, ca-bc, uk), proven by golden tests, with Canada's 2027 CPP/EI change switching on by itself on 2027-01-01.

**Architecture:** A location's tax becomes an ordered list of **components** (e.g. us-ca = `us-federal` + `us-ca`; ca-bc = `ca-federal` + `ca-bc`). Each component has its own effective-dated rule files, so federal 2027 can be published while a state is still on 2026. Components run in order and may read earlier components' lines (BC needs federal CPP/EI and taxable income). Locations without components keep `legacy-flat`.

**Tech Stack:** As Plan 1 (TypeScript strict, Vitest, zod, yaml). Browser automation (Hermes `browser_exec`) for the official-calculator cross-checks in Task 11.

**Spec:** `docs/superpowers/specs/2026-12-05-globalcomp-v3-design.md` · **Research (sources):** `docs/superpowers/research/2026-12-05-plan-2a/` (`us.json`, `canada.json`, `uk.json`, `bc.md`, `VERIFICATION.md`)

**Branch:** `v3/tax-2a`, based on `v3/foundation` @ `0e2ef5a` (PR #6, unmerged). PR targets `v3/foundation` until #6 merges.

## Global Constraints

- Every numeric parameter in YAML comes from `docs/superpowers/research/2026-12-05-plan-2a/*.json` or an official page fetched during the task, and carries `source: {name, url, asOf, verified}`. **No value may be estimated or extrapolated.** A value not yet published is **absent**; the older rule set stays in force and the result says so (Task 1 `stale`).
- `verified: true` only for values taken verbatim from an official source. Carry-forwards and labelled proxies (NYC 2025 schedule) are `verified: false` with a `note`.
- **CA SDI 2027 is NOT 1.4%** — that quote was fabricated (see VERIFICATION.md). No 2027 CA component file exists in this plan.
- Annual computation for a single resident filer, no dependants, standard deduction / personal allowance only. Employee pension/401k contributions are **not** deducted from take-home (non-goal); the UK employer pension minimum **is** an employer cost.
- Tax year boundaries: US and Canada calendar year (`YYYY-01-01`); UK `YYYY-04-06`.
- Money: the Plan 1 primitives (`Minor`, `applyBrackets`, `cappedContribution`, `mulRate`). Brackets in YAML are cumulative `upTo` in major units with a final `upTo: null`.
- Golden tests: expected values are written as explicit arithmetic from the cited tables (a different path from `applyBrackets`), with the source URL in a comment. Tolerance ±1 major unit for income tax, exact (±0.01) for capped contributions.

## Decisions made in this plan (Gena's calls — Michael can overturn)

| # | Decision | Why |
|---|---|---|
| D1 | **Employer profile** is a scenario input `employerSize: "small" \| "established"`, default `"established"`. Established = above all small-employer exemptions (BC EHT 1.95% — payroll > $1.5M, WA PFML employer share, NYC MCTMT 0.60% tier, UK apprenticeship levy). Small = exemptions apply. | These swing employer cost by 1–2% and depend on company size, which is the user's fact, not the location's. |
| D2 | **NY = New York City resident** (NYS + NYC tax). | Tech hiring in NY is overwhelmingly NYC; NYC tax is ~3.9%. |
| D3 | NYC 2026 filing schedule unpublished → use the **2025** IT-201-I schedule, `verified: false`, note "2025 schedule; 2026 unpublished". | No estimate allowed; the 2025 schedule is the latest official one. |
| D4 | **Not modelled, shown as such:** WA UI (rate = 115% of industry average, no published number), UK Employment Allowance (company-level, one-off), employer benefits. | A blank with a reason beats a guess. |
| D5 | WA workers' comp (L&I) is per hour: annualise at **2,080 hours**; class **4904** (clerical office). Employer = composite − employee deduction. | Standard full-time year; office class is the only defensible default. |
| D6 | WorkSafeBC: CU **763007** (Computer Software) 0.15% up to the max assessable payroll ($130,800 in 2027). 2026 cap unsourced → 2026 WorkSafeBC is `notModelled`. | Published CU rate for software firms. |
| D9 | **Canada = British Columbia only** (Michael, 2026-12-06). Location id `ca-bc` replaces `ca-on` everywhere (ids, migration, data, tests). | Michael's instruction. |
| D7 | NY UI uses the 3.4% normal-rate cap on the $17,600 base, `verified: false`, note "subsidiary and RSF not included". | Only the cap was verified. |
| D8 | US federal FUTA (0.6% on $7,000) lives in `us-federal`; the **state's** FUTA credit reduction (CA 1.5% for 2026) lives in the state component. | The reduction is a property of the state. |

## Review Focus

1. **Stale rules after a boundary.** Scenario `date: 2027-03-01` for us-ca must use federal **2027** + CA **2026**, and the result must carry a `stale` notice for `us-ca`. Owned by Task 1.
2. **Caps crossed mid-band.** Gross exactly at and $1 above each cap (SS wage base, CPP YMPE/YAMPE, EI MIE, UK UEL, PFML cap, WorkSafeBC max). Owned by each component task.
3. **High-income phase-outs.** UK personal allowance taper (£100,000–£125,140), Canadian BPA reduction (29%→33% bracket band), BC tax reduction phase-out, NY recapture, CA Mental Health Services Tax over $1M. Owned by Tasks 3, 4, 5, 8, 9, 10.
4. **Employer profile.** `small` vs `established` changes only the D1 lines; nothing else. Owned by Task 1 + each affected component.
5. **Legacy untouched.** The 6 locations still on `legacy-flat` keep exact v2 parity. Owned by Task 12.

---

### Task 0: Canada location becomes British Columbia

**Files:** `v3/src/data/ids.ts`, `v3/scripts/migrate-v2.ts`, `v3/data/**` (re-generated), `v3/tests/data/migration.test.ts`, `v3/tests/parity/v2-parity.test.ts`, spec §5.
- [ ] Change id `ca-on` → `ca-bc`, name "Canada — British Columbia", subdivision `BC` (v2 `canada` data, unchanged numbers). Re-run `npm run migrate`; `npm test` green incl. 900-case parity. Commit `refactor(v3): Canada location is British Columbia`.

---

### Task 1: Tax components, employer profile, stale-rule notices

**Files:**
- Modify: `v3/src/data/schema.ts`, `v3/src/data/load.ts`, `v3/src/engine/types.ts`, `v3/src/engine/compute.ts`, `v3/src/engine/jurisdictions/legacyFlat.ts`
- Test: `v3/tests/engine/components.test.ts`, fixture `v3/tests/fixtures/data-components/`

**Interfaces:**
- `Location.taxComponents?: string[]` (component ids, run in order). Absent → legacy path, unchanged.
- Component rule files: `data/tax/components/<componentId>/<effectiveFrom>.yaml`, each with `component: <id>`, `kind: <kind>`, `effectiveFrom`, optional `expectedNextFrom` (ISO date when a successor is due), `source`.
- `Dataset.componentRules: Map<string, TaxRuleSet[]>`. Loader errors: unknown component referenced by a location; component file whose `component` ≠ directory; duplicate `effectiveFrom`.
- `Scenario.employerSize?: "small" | "established"` (default `"established"`). New `ScenarioError` code `BAD_EMPLOYER_SIZE`.
- `interface JurisdictionContext { date: string; employerSize: "small" | "established"; prior: JurisdictionLines }` — `prior` = lines from earlier components.
- `Jurisdiction.employee(gross: Minor, rules: R, ctx: JurisdictionContext): JurisdictionLines`.
- `JurisdictionLines.notModelled?: { id: string; label: string; reason: string }[]`; `Result.notModelled` aggregates them.
- `Result.stale: { component: string; effectiveFrom: string; expectedNextFrom: string }[]` — rules used where `date >= expectedNextFrom`.
- `Result.rulesUsed` gains `component?: string` and lists every component.

- [ ] **Step 1:** Write the failing tests in `components.test.ts` with a fixture of two test kinds (`fixture-fed`: 10% income tax; `fixture-state`: reads `ctx.prior.incomeTax` and adds 10% of it as `stateSurtax`; emits `notModelled` "fixture UI"):
  - lines from both components appear; state surtax = 10% of federal tax (proves `ctx.prior`).
  - federal files 2026 + 2027, state only 2026 with `expectedNextFrom: 2027-01-01`: `date 2027-03-01` → `rulesUsed` has federal 2027 + state 2026, `stale` = `[{component: "fixture-state", effectiveFrom: "2026-01-01", expectedNextFrom: "2027-01-01"}]`; `date 2026-06-01` → `stale` empty.
  - `employerSize: "small"` reaches the jurisdiction via `ctx`; `employerSize: "huge"` → `BAD_EMPLOYER_SIZE`.
  - location referencing component `nope` → `DataError` naming `nope`.
- [ ] **Step 2:** `npm test -- components` → FAIL.
- [ ] **Step 3:** Implement. `legacyFlat` accepts and ignores `ctx`.
- [ ] **Step 4:** `npm test` → all green, **including the 900-case parity** (legacy path unchanged).
- [ ] **Step 5:** Commit `feat(v3): tax components, employer profile, stale-rule notices`.

---

### Task 2: Generic tax helpers

**Files:** Create `v3/src/engine/taxlib.ts`; Test `v3/tests/engine/taxlib.test.ts`

**Interfaces:**
- `bracketsFromYaml(b: { upTo: number | null; rate: number }[]): Bracket[]` (major → Minor; throws if last `upTo` ≠ null).
- `band(base: Minor, lower: Minor, upper: Minor | null, rate: number): Minor` — rate × max(0, min(base, upper) − lower).
- `taper(amount: Minor, income: Minor, start: Minor, end: Minor, reduceTo: Minor): Minor` — linear reduction from `amount` at `start` to `reduceTo` at `end` (used by Canadian BPA, UK PA taper with `reduceTo = 0`).

- [ ] **Step 1:** Tests: `band(toMinor(80000), toMinor(12570), toMinor(50270), 0.08) === toMinor(3016)`; `band(...)` below lower → 0; `taper(toMinor(12570), toMinor(110000), toMinor(100000), toMinor(125140), 0 as Minor) === toMinor(7570)` (UK: −£1 per £2 over £100k); `taper` at/above `end` → `reduceTo`; `bracketsFromYaml` rejects a list without a final `null`.
- [ ] **Steps 2–5:** RED → implement → GREEN → commit `feat(v3): tax helper primitives`.

---

### Task 3: `us-federal` component

**Files:** `v3/src/engine/jurisdictions/usFederal.ts`, schema kind `us-federal`, data `data/tax/components/us-federal/2026-01-01.yaml`, `2027-01-01.yaml`; Test `v3/tests/golden/us-federal.test.ts`

**Rules (values from `us.json`):** taxable = gross − standard deduction (2026 $16,100; 2027 $16,600); single brackets (2026 Rev. Proc. 2025-32 Table 3; 2027 Rev. Proc. 2026-35 Table 3). Employee: SS 6.2% to wage base (2026 $184,500; 2027 $192,300), Medicare 1.45% uncapped, Additional Medicare 0.9% over $200,000 (employee only). Employer: SS 6.2% to base, Medicare 1.45%, FUTA 0.6% on first $7,000. `expectedNextFrom` on 2027 file: `2028-01-01`.

- [ ] **Step 1:** Golden tests (2026 unless stated):
  - $150,000: income tax = 17,966 + 0.24 × (133,900 − 105,700) = **24,734**; SS **9,300**; Medicare **2,175**; employer SS 9,300, Medicare 2,175, FUTA **42**.
  - $184,500 vs $184,501: SS = **11,439.00** both (cap).
  - $300,000: SS 11,439; Medicare 4,350; Additional Medicare 0.009 × 100,000 = **900**; income tax = 58,448 + 0.35 × (283,900 − 256,225) = **68,134.25**.
  - 2027, $150,000: taxable 133,400; tax = 18,549 + 0.24 × (133,400 − 109,125) = **24,375**.
- [ ] **Steps 2–5:** RED → implement → GREEN → commit `feat(v3): us-federal tax and FICA`.

---

### Task 4: `us-ca` component

**Files:** `usCa.ts`, kind `us-ca`, data `data/tax/components/us-ca/2026-01-01.yaml` (`expectedNextFrom: 2027-01-01`); Test `tests/golden/us-ca.test.ts`

**Rules (`us.json`, FTB 2026 Schedule X, EDD):** CA taxable = gross − $5,900; Schedule X brackets; minus personal exemption credit $158 (floor 0); + Mental Health Services Tax 1% of taxable over $1,000,000. Employee SDI 1.3%, **no wage cap**. Employer: UI 3.4% on $7,000; ETT 0.1% on $7,000; FUTA credit reduction 1.5% on $7,000 (2026).

- [ ] **Step 1:** Golden tests: $150,000 → taxable 144,100; tax = 3,310.88 + 0.093 × (144,100 − 75,197) − 158 = **9,560.86**; SDI **1,950**; employer UI 238, ETT 7, FUTA-reduction 105. $1,200,000 → includes MHST 0.01 × (1,194,100 − 1,000,000) = **1,941**. `date 2027-02-01` → `stale` contains `us-ca`.
- [ ] **Steps 2–5:** RED → implement → GREEN → commit `feat(v3): California PIT, SDI, employer UI/ETT`.

---

### Task 5: `us-ny` component (NYS + NYC)

**Files:** `usNy.ts`, kind `us-ny`, data `data/tax/components/us-ny/2026-01-01.yaml`, `2027-01-01.yaml`; Test `tests/golden/us-ny.test.ts`

- [ ] **Step 0 (source first):** Fetch NY Tax Law §601(d-1) (tax benefit recapture) from nysenate.gov and the NYS-50-T-NYS recapture tables if present; record the recapture rule and amounts for single filers 2026 and 2027 in `docs/superpowers/research/2026-12-05-plan-2a/ny-recapture.md` with verbatim quotes. If the statute text can't be resolved to exact amounts, stop and record the gap — do not approximate.

**Rules:** NYS taxable = gross − $8,000; NYS brackets (§601, 2026 and 2027 schedules in `us.json`) + recapture (Step 0). NYC: 2025 schedule (D3) on the same taxable income. Employee: PFL (2026 0.432% max $411.91; 2027 0.452% max $451.81); SDI 0.5% max **$31.20/yr** ($0.60/week × 52). Employer: UI 3.4% on $17,600 (D7, unverified); MCTMT 0.60% established / 0.055% small (D1).

- [ ] **Step 1:** Golden tests: $60,000 (below recapture) NYS tax = 586 + 0.054 × (52,000 − 13,900) = **2,643.40** (2026); NYC = 1,813 + 0.03876 × (52,000 − 50,000) = **1,890.52**; PFL **259.20**; SDI **31.20**. $150,000 and $300,000 cases with recapture values derived in Step 0. 2027 $60,000 NYS = (2027 table) derived in-test from `us.json`.
- [ ] **Steps 2–5:** RED → implement → GREEN → commit `feat(v3): New York State + NYC tax, PFL, SDI, MCTMT`.

---

### Task 6: `us-tx` component

**Rules:** no state income tax. Employer UI 2.7% (new employer) on $9,000 (2026, `expectedNextFrom: 2027-01-01`).
- [ ] Golden: $150,000 → employer UI **243**; no employee state lines. RED → GREEN → commit `feat(v3): Texas employer UI`.

---

### Task 7: `us-wa` component

**Rules:** no wage income tax in 2026/2027 (note: WA's 9.9% tax on income over $1M starts 2028 — out of scope). Employee: PFML 1.13% × 71.43% on wages up to $184,500; WA Cares 0.58% uncapped; L&I employee deduction $0.1007/h × 2,080. Employer: PFML 1.13% × 28.57% to cap (established only, D1); L&I (0.2223 − 0.1007)/h × 2,080 (2026), 2027 L&I file with 0.2309 / 0.10425 (PFML/WA Cares carried, flagged). `notModelled`: WA UI (D4).

- [ ] Golden (2026, $150,000): PFML employee = 150,000 × 0.0113 × 0.7143 = **1,210.74**; WA Cares **870**; L&I employee **209.46**; employer PFML **484.26** (established) / 0 (small); employer L&I **252.93**; `notModelled` contains `wa-ui`. $200,000 → PFML on $184,500 only. RED → GREEN → commit `feat(v3): Washington PFML, WA Cares, L&I`.

---

### Task 8: `ca-federal` component

**Files:** `caFederal.ts`, kind `ca-federal`, data `data/tax/components/ca-federal/2026-01-01.yaml`, `2027-01-01.yaml`; Test `tests/golden/ca-federal.test.ts`

**Rules (`canada.json`, T4127):** CPP = (base + first additional) rate × (min(gross, YMPE) − 3,500); report as two lines `cpp-base` (base rate) and `cpp-first-additional` (1%). CPP2 = 4% × (min(gross, YAMPE) − YMPE)⁺. EI = rate × min(gross, MIE). Taxable = gross − cpp-first-additional − CPP2. Federal tax = brackets(taxable) − 14% × (BPA + min(CEA, gross) + cpp-base + EI), floor 0. BPA tapers from max to min between the 29% and 33% thresholds (`taper`). Employer: CPP, CPP2 equal to employee; EI × 1.4.
2026: CPP 5.95% (base 4.95%), YMPE 74,600, YAMPE 85,000, EI 1.63% MIE 68,900, BPA 16,452 → 14,829 over 181,440–258,482, CEA 1,501. 2027: CPP 5.75% (base 4.75%), YMPE 76,700, YAMPE 87,400, EI 1.64% MIE 70,800, BPA 16,879 → 15,214 over 186,157–265,203, CEA 1,540; source note "T4127-JAN 2027: some changes effective if enacted as proposed".

- [ ] **Step 1:** Golden (exact, from rate tables): 2026 $100,000 → CPP **4,230.45**, CPP2 **416.00**, EI **1,123.07**; 2027 $100,000 → CPP **4,209.00**, CPP2 **428.00**, EI **1,161.12**; `date 2026-12-31` vs `2027-01-01` switch both. Federal income tax values are pinned in **Task 11** from CRA PDOC; here assert only `taxable === 100,000 − 711 − 416 = 98,873` (2026).
- [ ] **Steps 2–5:** RED → implement → GREEN → commit `feat(v3): Canada federal tax, CPP/CPP2, EI`.

---

### Task 9: `ca-bc` component

**Files:** `caBc.ts`, kind `ca-bc`, data `data/tax/components/ca-bc/2026-01-01.yaml`, `2027-01-01.yaml`; Test `tests/golden/ca-bc.test.ts`

**Rules (`bc.md`):** BC tax = brackets(federal `taxable`) − 5.60% × (13,216 + cpp-base + EI) − BC tax reduction, floor 0. Reduction = min(basic BC tax, max(0, 690 − 3.56% × (net income − 25,570))), net income = federal `taxable`. Brackets/BPA identical in 2026 and 2027 (indexation paused). Employer: EHT 1.95% established / 0 small (D1); WorkSafeBC 0.15% to $130,800 (2027 file only); 2026 file emits `notModelled` WorkSafeBC (D6).
- [ ] Golden: 2026 $100,000 → taxable 98,873; BC basic = 0.056 × 50,363 + 0.077 × (98,873 − 50,363) = **6,555.60**; credits 0.056 × (13,216 + 3,519.45 + 1,123.07) = **1,000.08**; BC tax **5,555.52**. $40,000 → reduction applies (690 − 0.0356 × (taxable − 25,570)). EHT $100,000 established **1,950**, small **0**. 2027 $150,000 WorkSafeBC **196.20** (130,800 × 0.0015). RED → GREEN → commit `feat(v3): British Columbia tax, EHT, WorkSafeBC`.

---

### Task 10: `uk` component

**Files:** `uk.ts`, kind `uk`, data `data/tax/components/uk/2026-04-06.yaml`, `2027-04-06.yaml` (2027/28 annual secondary threshold £5,000 carried, `verified: false`, note "only weekly £96 published"); Test `tests/golden/uk.test.ts`

**Rules (`uk.json`):** PA 12,570 tapered £1 per £2 over £100,000; bands on (gross − PA): 20% to 37,700, 40% to 125,140 total income threshold, 45% above. Employee NI 8% PT–UEL (12,570–50,270), 2% above. Employer NI 15% above ST £5,000; pension 3% of qualifying earnings £6,240–£50,270; apprenticeship levy 0.5% established only (D1). `notModelled`: Employment Allowance (D4).

- [ ] **Step 1:** Golden (2026/27): £80,000 → income tax **19,432.00**, employee NI **3,610.60**, net **56,957.40**, employer NI **11,250.00**, pension **1,320.90**, levy **400** (established). £110,000 → PA 7,570; taxable 102,430; tax = 7,540 + 0.4 × 64,730 = **33,432**. £125,140 and £150,000 cases (PA 0; 45% band). `date 2026-04-05` → `NO_RULES` (no 2025/26 file — documented).
- [ ] **Steps 2–5:** RED → implement → GREEN → commit `feat(v3): UK income tax, NI, pension, levy`.

---

### Task 11: Official-calculator cross-checks (Canada PDOC, GOV.UK)

**Files:** `docs/superpowers/research/2026-12-05-plan-2a/calculator-checks.md`; extend `tests/golden/ca-federal.test.ts`, `ca-bc.test.ts`, `uk.test.ts`

- [ ] **Step 1:** In a browser (Hermes `browser_exec`), run CRA **PDOC** (Payroll Deductions Online Calculator) for Ontario, annual pay period, salary $60,000 / $100,000 / $200,000, 2026 (Jan–Dec 2026 tables), TD1 claim codes 1. Record federal tax, provincial tax, CPP, CPP2, EI exactly as shown, with screenshots saved next to the md.
- [ ] **Step 2:** Pin those values as golden expectations for `ca-federal` + `ca-bc` combined (tolerance ±1 CAD for tax, exact for CPP/EI). Run → if RED, debug the rule implementation, not the expectation (systematic-debugging). Document any principled difference (PDOC is withholding, not return liability) in the md before accepting it.
- [ ] **Step 3:** Run the GOV.UK / HMRC take-home estimator (or HMRC "Check your Income Tax" tools if the estimator is unavailable) for £80,000 and £150,000, 2026/27; record and compare with Task 10 goldens.
- [ ] **Step 4:** Commit `test(v3): official-calculator cross-checks (PDOC, HMRC)`.

---

### Task 12: Switch the six locations; keep the rest on legacy

**Files:** `data/locations/{us-ca,us-ny,us-tx,us-wa,ca-bc,uk}.yaml` (add `taxComponents`), delete their `data/tax/<loc>/legacy.yaml`; modify `tests/parity/v2-parity.test.ts` (only locations without `taxComponents`); create `scripts/v2-diff-report.ts` + `npm run report:v2-diff`

- [ ] **Step 1:** Update parity test to iterate locations without `taxComponents` and assert the case count is **6 × 5 × 5 × 3 = 450**. Add a test that every switched location's `compute` returns no `legacy-flat` rule in `rulesUsed`.
- [ ] **Step 2:** RED → edit data → GREEN; `npm run data:check` passes.
- [ ] **Step 3:** `report:v2-diff` prints, for each switched location × L2/L4/L6 at P50: v2 take-home vs v3, v2 employer cost vs v3, % difference. Save the output to `docs/superpowers/research/2026-12-05-plan-2a/v2-vs-v3.md` (this is what Michael will read).
- [ ] **Step 4:** Commit `feat(v3): real tax rules live for US, Canada (BC), UK`. Push branch, open PR to `v3/foundation`. Do not merge.

---

## Done when

- All golden tests green; PDOC and HMRC cross-checks recorded and matching within tolerance.
- `date 2027-01-01` switches Canada CPP to 5.75% / EI to 1.64% without code changes.
- 450-case legacy parity green for the 6 untouched locations.
- `v2-vs-v3.md` shows the size of v2's flat-rate error per location.
- No YAML value lacks a source; no value is estimated.
