# GlobalComp v3 — Plan 4: UI + cutover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Native execution — Michael said Go.

**Goal:** A mobile-first Preact UI that runs `compute()` in the browser, then Cloud Run serves the Vite `dist/` as v3.0.0.

**Architecture:** Hydrate `src/generated/dataset.json` into a `Dataset`. URL + localStorage hold scenario. Role cost is the default screen (chips → hero = employer total cost). Compare and About are extra routes. Dockerfile multi-stage: `npm run data:build && npm run build` → nginx `dist/`.

**Tech Stack:** Vite, Preact, existing v3 engine, plain CSS (no Bootstrap, no CDN). Chart.js skipped — Compare is a table (Ruling: table is the accessible equivalent the spec requires).

**Spec:** `docs/superpowers/specs/2026-12-05-globalcomp-v3-design.md` §6.3–6.4, §8–9.

## Global Constraints

- Engine money is `Minor`; display via `toMajor` + `Intl`.
- v2 URL `?role=&level=&country=` keeps working; `country=usa` → `us-ca`.
- Bands stay legacy/unverified until Plan 3; UI shows `confidence`.
- DE/ES/PL/LT/SK/UA stay `legacy-flat`; UI does not hide them.
- No `node:fs` in the browser bundle.
- Pin `CLOUDSDK_PYTHON=/opt/homebrew/bin/python3` on deploy.

## Review Focus

1. Empty URL → no compute, no NaN hero.
2. `country=usa` lands on California, not a missing location.
3. Custom gross ≤ 0 surfaces `ScenarioError`, does not crash.
4. Stale / notModelled / unverified band are visible on Role cost.
5. Keyboard: chips are radios, hero has a text equivalent of any chart.

---

### Task 1: Hydrate compiled JSON

**Files:** Create `v3/src/data/hydrate.ts`. Test: `v3/tests/data/hydrate.test.ts`.

- [ ] `hydrateDataset(compiled: CompiledDataset): Dataset` rebuilds the Maps. `compute` on hydrated UK engineer L2 date 2026-12-06 equals compute on `loadDataset("data")` (net and totalCost).

### Task 2: URL parse/serialize

**Files:** Create `v3/src/ui/url.ts`. Test: `v3/tests/ui/url.test.ts`.

- [ ] `parseSearch(qs)` / `toSearch(state)`.
- [ ] `country=usa` → location `us-ca`; `canada` → `ca-bc`; unknown country ignored.
- [ ] Round-trip role, level, location, bandPoint, screen.

### Task 3: Vite + Role cost + Compare + About

**Files:** `v3/index.html`, `v3/vite.config.ts`, `v3/src/ui/*`, `v3/src/engine/browser.ts`.

- [ ] 3 taps (role, level, location) show hero = employer `totalCost` at P50.
- [ ] Lines, sources, stale, notModelled, band confidence.
- [ ] Compare table: 12 locations, same role/level.
- [ ] About: sources + asOf from the last compute / dataset.

### Task 4: Docker cutover + deploy

**Files:** root `Dockerfile`, `.gcloudignore`, `deploy.sh`, `nginx.conf`.

- [ ] Image contains only `dist/`. Local `:8080` and Cloud Run serve v3. Version in About is 3.0.0.
