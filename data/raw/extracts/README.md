# Raw extracts

Public-data inputs to `npx tsx scripts/band-build.ts`. Layout: `<location>/<role>/<source-slug>.yaml`.
Nothing here is hand-typed from memory: every extract names its source, URL, as-of date and
how it was obtained, and a source that has not been checked is `verified: false` with
"unverified" in its name. No extract, no band: a cell without extracts keeps its
`legacy — unverified` band.

Two extract kinds:

- **observations** (`data:` list of per-level salaries) — the only kind `band-build` turns into bands.
- **percentiles** (`kind: percentiles`) — a statistics office's published P10–P90 for a whole occupation: BLS OEWS
  (`scripts/bls-oews-fetch.ts`, unmodified API response in `data/raw/api/`) and ONS ASHE for the UK
  (`scripts/ashe-fetch.ts`, unmodified ONS workbook in `data/raw/api/`). `band-build` turns them into bands only for
  the locations `data/raw/level-model.yaml` lists in `appliesTo`; a point the source suppresses stops the build.

Licence and terms of each candidate source: `docs/superpowers/research/2026-12-09-plan-3/sources.md`.
