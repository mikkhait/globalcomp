# GlobalComp v3 — Design

Status: DRAFT for Michael's sign-off. Nothing in this document is built yet.
Date: 2026-12-05. Repo: `mikkhait/globalcomp`, branch `design/v3-overhaul`.
Replaces: v2.11.0 (static ES-module site, nginx on Cloud Run).

Legend: **[Michael]** = decided by Michael. **[Gena's call]** = proposed default, Michael can overturn.

---

## 1. Intent

**[Michael]** The decision this tool serves: *"How much is a role going to cost me in a
location, and what is the fair comp to pay the person?"*

v2 cannot answer that honestly:

- Take-home and employer cost are `gross × (1 − sum of flat rates)`. No brackets, no
  thresholds, no contribution caps. Error grows with salary — worst at L5–L6.
- Salary bands have no source. FX has provenance; the "fair comp" numbers don't. Release
  notes describe a past band change as a "~3% conservative uplift".
- Salary data is duplicated: `salaryRanges` (3 countries, dead — not read by the UI) and
  `countries.*.roles` (9 countries, live). They disagree (US L4 engineer: $144.2–185.4K vs
  $159.7–200.9K).
- Tax rates live inside the `costOfLiving` block; overhead is a fixed $850/mo labelled "2024".
- Only salaried employment is modelled. Poland (B2B) and Ukraine (FOP) commonly use
  contractor structures with radically different cost and take-home.
- Tax changes cannot be scheduled (CRA 2027 rates had to be held back manually).
- Zero tests on any calculation. Chart.js loads unpinned from a CDN. Deploy is a manual
  `gcloud` script whose auth is currently broken; production's version is unknown.

**v3 is a rebuild around two numbers for a role × level × location:**
1. **Fair pay** — a market band built from public data, with its sources visible.
2. **Total cost to the company** — that pay plus every employer contribution, cap-accurate,
   plus overhead.

Take-home for the person and cross-location comparison support those two numbers.

## 2. Goals

1. **Fair pay is evidence, not a guess**: every band is built from named public sources with
   dates; the UI shows the sources and how the band was derived.
2. **Correct-to-the-dollar cost math**: progressive income tax, social contributions with
   floors/ceilings, employer contributions with caps, per jurisdiction.
3. **Effective-dated rules**: tax changes are data with `effectiveFrom`; future changes ship
   early and switch on by themselves.
4. **Employment model is an input** where it materially changes cost (PL B2B, UA FOP).
5. **One tap from "cost here" to "cost here vs. there"** for the same role and level.
6. **Shareable scenarios** via URL.
7. **Tested**: golden-number tests against official calculators gate every deploy.
8. **Zero-touch ops**: merge to `main` deploys; monthly FX refresh is a CI job that opens a PR.

## 3. Non-goals (v3.0)

- Accounts, login, database, server-side API. It stays a static site.
- Equity / RSU / option valuation and vesting.
- Benefits modelling beyond a single "annual bonus %" input and the overhead line.
- Expanding beyond the current 9 countries and 5 roles (US is split into 4 states, §5).
- Personal tax situations: dependants, joint filing, itemised deductions, church tax,
  non-resident and expat regimes (e.g. Spain's Beckham law).
- Localisation of UI text.
- Private or paid compensation data. **[Michael]** Bands come from public data only;
  the repo stays public.

## 4. Anti-goals (failure even if it "works")

- A "fair pay" number with no visible source, sample basis or date behind it.
- A rate change that ships without a golden test proving the output.
- Mobile regression: v2's 3-tap, zero-scroll path to the hero number must survive.
- Precision theatre: bands render rounded (nearest 1K in local currency); tax math is exact
  internally but displayed at sensible precision.

## 5. Scope of the model

### Locations
| Country | Granularity |
|---|---|
| USA | **[Michael]** 4 states: **CA, NY, TX, WA**. Each is its own location with its own state rules (TX, WA: no state income tax; WA's payroll programs and CA SDI / NY SDI-PFL still apply) and **[Gena's call]** its own pay band, because public US pay data differs materially by state. |
| Canada | **[Michael]** British Columbia only (federal + BC), 2026-12-06. |
| Germany | Steuerklasse I, no church tax, statutory health insurance at the average Zusatzbeitrag, all contribution ceilings (BBG). |
| UK, Spain, Poland, Lithuania, Slovakia, Ukraine | National rules, single resident filer. |

That is 12 locations: 4 US states + 8 countries.

### Roles × levels (unchanged)
Roles: engineer, dataEngineer, devOpsEngineer, pm, designer. Levels: L2–L6.
Level/role definitions (responsibilities, impact) migrate as content. Public sources use
their own level names; the mapping from each source's levels to L2–L6 is written down per
source in the data, not implied. **[Gena's call]**

### What "fair pay" means **[Gena's call]**
- The band for a role × level × location is the **market P25–P75** of the public data
  assembled for it, with **P50 as the recommended offer point**.
- Each band records: sources used, sample basis per source (e.g. "Levels.fyi, n=214,
  2026-H2"), as-of date, the level mapping applied, and a **confidence** label:
  - `high` — two or more independent sources agree within 15% at P50
  - `medium` — one solid source, or sources disagree by more than 15%
  - `low` — thin or indirect data (expected for some EU/UA cells); UI flags it plainly
- Until a band is re-sourced, it carries `source: legacy v2.11.0 — unverified` and the UI
  says so.

Candidate public sources (the builder confirms licence/terms before using any):
- US: pay ranges in job postings (CA, NY and WA require them by law), BLS OEWS by state,
  Levels.fyi public data.
- UK: ONS ASHE, Levels.fyi, posted ranges.
- Germany / Spain / Lithuania / Slovakia: Eurostat and national statistics offices,
  Levels.fyi, posted ranges where available.
- Poland: justjoin.it / nofluffjobs public salary ranges (postings disclose ranges), GUS.
- Ukraine: DOU.ua salary survey (published semi-annually), Djinni public stats.
- Canada: Statistics Canada / Job Bank wage data, Levels.fyi.

### Employment models
| Location | Models |
|---|---|
| All | `employee` (statutory payroll) |
| Poland | + `b2b` — JDG, flat 19% ("liniowy") + standard ZUS + health 4.9% |
| Ukraine | + `fop` — FOP group 3: 5% single tax + ESV at the minimum + military levy |
| Others | `contractor` — company cost only |

**Contractor take-home scope [Gena's call]:**
- PL B2B and UA FOP: full take-home computed. Assumptions shown in the UI: zero deductible
  business expenses; standard (not preferential "mały ZUS" / start-up) contributions; VAT
  ignored (pass-through); the invoice amount equals the company's cost.
- Generic `contractor`: company cost only. No net take-home shown; column labelled
  "contractor's own tax — not modelled". No tax rules are written for it.

### Scenario date
Defaults to today. User may set a future start date; the engine applies rules in force then.
**[Gena's call]** FX is always the latest merged snapshot, never projected. The UI shows
"FX as of <date>" next to every converted figure.

### Bonus **[Gena's call]**
`bonusPct` is added to annual gross and taxed as ordinary income for the full tax year,
including contribution caps. Supplemental-withholding methods change withholding timing,
not annual liability, so they are out of scope. Golden tests include one bonus case per
location.

### Overhead **[Gena's call]**
Per-location monthly overhead (equipment, software, workspace stipend) replaces the single
$850 constant. Migrated value stays $850 everywhere and is marked unverified until set.
Michael can override it in the UI; overrides persist in the URL.

## 6. Architecture

```
data/
  locations/<loc>.yaml     # currency, CoL, overhead, notes, sources
  tax/<loc>/<year>.yaml    # effective-dated tax + contribution parameters
  bands/<role>/<loc>.yaml  # P25/P50/P75 per level, sources, sample basis, confidence
  fx/<yyyy-mm>.yaml        # monthly FX snapshot with provenance
  content/levels.yaml, roles.yaml
schema/                    # schema for every data file
src/engine/                # pure TS, no DOM: compute(scenario) -> Result
  jurisdictions/<loc>.ts   # rule functions, parameterised by tax YAML
src/ui/                    # presentation only
tests/golden/              # expected outputs from official calculators
scripts/                   # fx-refresh, band-build, data compile
```

### 6.1 Data
- One schema-validated file per concern. CI fails on schema errors.
- Every value or block carries `source: {name, url, asOf}`.
- Tax files carry `effectiveFrom` / optional `effectiveTo`. The CRA 2027 parameters land as a
  2027 file and activate on 2027-01-01 automatically.
- Band files are produced by a documented `band-build` step from raw source extracts kept in
  the repo (public data only), so any band can be regenerated and audited.
- Data compiles at build time into a typed JSON bundle; the browser never parses YAML.

### 6.2 Engine
- Pure functions, TypeScript strict. Input:
  `{location, role, level, model, gross? | bandPoint (P25|P50|P75), date, bonusPct?, overheadOverride?}`.
- Output: `{gross, employee: {incomeTax[], social[], net, effectiveRate}, employer: {contributions[], overhead, totalCost}, band, fxUsed, rulesUsed[]}`.
- `rulesUsed` and `band.sources` render as "how this was calculated" — the provenance trail.
- Money in integer minor units (or a decimal library); no float accumulation.
- One interface per jurisdiction; adding a location = rule module + data + golden tests.

### 6.3 UI
- Vite + TypeScript. **[Gena's call]** Preact; Chart.js bundled and version-pinned; no
  runtime CDN scripts.
- Screens:
  1. **Role cost** (default): pick role, level, location (chips). Hero card: **total annual
     cost to the company at P50**. Directly under it: fair pay band P25–P50–P75 with its
     confidence label, employee take-home, employer cost breakdown line by line, each with
     its source. Band-position slider (P25…P75 or custom gross), bonus %, model toggle.
  2. **Compare**: same role and level across any of the 12 locations — table + chart of
     fair pay (P50), total company cost, take-home, take-home in purchasing-power terms,
     in a chosen display currency. One tap from Role cost.
  3. **About the data**: every source with dates and sample basis; freshness per location;
     release notes.
- Keeps from v2: chip selectors, hero number, progressive disclosure, iOS tap-target fix,
  localStorage memory, URL params. v2 params (`?role=&level=&country=`) keep working;
  `country=usa` maps to CA.
- Accessibility: keyboard reachable, labelled controls, every chart has a data-table equivalent.

### 6.4 Build, test, deploy
- **[Michael]** Stays a static site on the existing Google Cloud setup (Cloud Run service
  `compensation-calculator`, project `khait-personal`, `us-west1`). What changes is how it
  gets there:
  - GitHub Actions authenticates to GCP with Workload Identity Federation — no keys in the
    repo or on Michael's laptop. One-time setup needs Michael's GCP login.
  - Every PR: typecheck, lint, schema validation, unit + golden tests, build, then a
    **no-traffic tagged Cloud Run revision** (`pr-<n>`) whose URL is posted on the PR.
  - Merge to `main`: deploy and shift 100% traffic. No manual step.
  - The container is nginx serving the built `dist/` only — not the repo root, which v2
    copies wholesale today (docs, scripts, AGENTS.md all end up publicly served).
- Monthly FX: scheduled Action on the 1st fetches Frankfurter (ECB) + NBU, writes
  `data/fx/<yyyy-mm>.yaml`, opens a PR. Merging publishes.
- **[Gena's call]** Hermes cron `d50ce01668fe` is retired after cutover; a lighter Hermes
  reminder for tax-year renewals and twice-yearly band refreshes replaces it.
- Freshness check in CI: warns when a tax file passes its expected renewal date without a
  successor, or a band's as-of date is older than 12 months.

## 7. Testing

- **Golden tests**: for each location × employment model, at least 3 gross points
  (L2 P25, L4 P50, L6 P75) plus one bonus case, with expected employee net and employer
  cost taken from the official calculator, recorded with source URL and date:
  - UK: HMRC / GOV.UK tables · Canada: CRA PDOC · USA: IRS Pub 15-T, SSA wage base, and
    CA EDD / NY DTF / WA ESD & L&I tables · Germany: BMF Lohnsteuerrechner
  - Others: national tax-authority calculators or published tables; where none exists, a
    hand-worked example from published rates, documented in the test.
- Tolerance: ±1 currency unit per year for income tax; exact for capped contributions.
- **Property tests**: net ≤ gross; employer cost ≥ gross for employees; monotonic in gross.
- **Band tests**: P25 ≤ P50 ≤ P75; level-monotonic (L(n+1) P50 > L(n) P50); every band has
  ≥1 source with a date.
- **Parity check** (phase 1): migrated bands equal v2.11.0 live bands, so the rewrite
  changes math before it changes inputs.

## 8. Migration and cutover

1. v3 is built in the same repo; v2 stays live until cutover.
2. One-shot migration converts `data.js` → YAML, drops dead `salaryRanges`, maps the v2
   `usa` bands to all 4 states as `legacy — unverified`.
3. Each PR gets a preview URL; Michael reviews there.
4. Cutover = merge to `main` once phases 0–4 are done. Version v3.0.0.
5. Rollback = Cloud Run traffic back to the last v2 revision (kept for 30 days).

## 9. Delivery phases

**[Gena's call]** Band sourcing moved ahead of launch: "fair comp" is half of the core
question, so it can't ship as "later".

| Phase | Outcome | Done when |
|---|---|---|
| 0 | Scaffold, CI, WIF auth, PR preview revisions | Empty v3 app deploys to a `pr-<n>` URL from a PR |
| 1 | Schema + migration with legacy provenance | Schema CI green; parity check passes |
| 2 | Engine: `employee` model, 12 locations, golden tests | All golden tests green; CRA 2027 activates on date |
| 3 | Fair-pay bands from public data | Every band has ≥1 dated public source and a confidence label; `low` cells listed for Michael |
| 4 | UI: Role cost, Compare, About; mobile-first | 3-tap path to hero on a 390 px viewport; Michael signs off on preview |
| — | **Cutover → v3.0.0** | Prod serving v3; v2 revision retained for rollback |
| 5 | Contractor models (PL B2B, UA FOP, generic) | Golden tests for each |
| 6 | FX Action, freshness checks, retire Hermes cron | First automated FX PR merged |

## 10. Left to the builder

Package manager, lint config, component breakdown, chart choices beyond "Chart.js pinned",
exact YAML field names, test framework (Vitest assumed), workspace layout, CSS approach
(Bootstrap may be dropped for plain CSS), commit granularity, which candidate public sources
to use per cell (within §5's rules), manual vs. scripted extraction of band data (terms of
each source must be respected).

## 11. Resolved questions

| # | Question | Answer |
|---|---|---|
| 1 | What decision does it serve? | **[Michael]** What a role costs in a location, and the fair comp to pay |
| 2 | US states | **[Michael]** CA, NY, TX, WA |
| 3 | Hosting | **[Michael]** "Keep static here" — read as: static site on the existing Cloud Run service |
| 4 | Band sourcing | **[Michael]** Public data; repo stays public |
| 5 | Bonus tax treatment | **[Gena's call]** Ordinary income, annual basis |
| 6 | Contractor take-home | **[Gena's call]** PL B2B + UA FOP computed; others cost-only |
| 7 | FX for future dates | **[Gena's call]** Latest snapshot, dated in UI |
