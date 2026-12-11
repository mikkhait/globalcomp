# GlobalComp

A static web app that answers two questions for a role in a location: what it costs an employer to hire, and what fair pay looks like. It compares locations in USD, with itemised tax for California, New York, Texas, Washington, British Columbia, the UK, Germany, Poland, Lithuania, Slovakia, Spain and Ukraine.

Salary bands come from public data only, and the repository is public. Any number that has not been sourced is labelled `unverified` in the data.

## Run it

Requires Node 26 or newer.

```bash
npm ci
npm run dev          # Vite dev server
npm test             # unit, golden and data tests
npm run typecheck
npm run data:check   # validate everything under data/
npm run build        # static site into dist/
```

Or build the production image and serve it on http://localhost:8080:

```bash
docker-compose up --build
```

## Layout

```
data/        # all numbers, as YAML: bands, locations, tax, fx, content, raw extracts
src/data/    # schemas (zod), loader, compiler
src/engine/  # pure TypeScript: money, tax components, compute()
src/ui/      # Preact app
scripts/     # check-data.ts, band-build.ts, fx-refresh.ts
tests/       # engine, golden tax cases, data rules, UI
docs/        # dated design spec, plans and research from the rebuild
.github/     # CI gate, monthly FX refresh
Dockerfile, nginx.conf, deploy.sh   # static hosting on Cloud Run
```

## Data

Every value in `data/` carries a source with a date and a `verified` flag. Salary bands are built from raw public extracts under `data/raw/extracts/` by `npx tsx scripts/band-build.ts`; a write prints every P50 and confidence change against the committed band, and `--check` exits 1 if a committed band differs from what its extracts build to. Confidence follows the fair-pay definition: `high` = two or more verified sources agree within 15% at every P50, `medium` = one verified source or sources that disagree, `unverified` = no verified source. Unverified observations never feed a band that also has verified data. The data tests enforce P25 ≤ P50 ≤ P75, a dated source on every band, level-monotonic P50 (two known UK exceptions are registered in `tests/data/bands.test.ts`), and that anything unverified says so in its source name.

## Employment models

`Scenario.model` is `employee` (everywhere), `b2b` (Poland: JDG on the 19% flat tax, standard ZUS, 4.9% health) or `fop` (Ukraine: group 3, 5% single tax, ESV at the minimum, 1% military levy). A contractor model is listed under `models:` in the location file and points at its own component chain in `data/tax/components/`. For these models the invoice is the company's whole cost (no employer lines, no overhead) and the take-home is the contractor's after their own taxes. The assumptions the numbers rest on (zero deductible expenses, standard contributions, VAT passed through) come back in `Result.notModelled`. FOP group 3 is refused above its annual revenue limit (`MODEL_NOT_APPLICABLE`). The generic cost-only `contractor` model is not built. On the Role cost screen an **Employment model** control appears only where a location lists a contractor model (Poland, Ukraine); it defaults to employee, is carried in the URL as `model=` (omitted for employee), and resets to employee when the location changes to one without it. Compare stays employee-only.

## FX

`data/fx/<yyyy-mm>.yaml` is a monthly snapshot (USD per unit, six decimals) from Frankfurter (ECB) and the National Bank of Ukraine; the newest month is the one the app uses. `.github/workflows/fx-refresh.yml` runs `scripts/fx-refresh.ts` on the 1st, runs the data check, tests and build, and opens a pull request. Merging it publishes. Run it by hand with `npx tsx scripts/fx-refresh.ts --dry-run` (add `--month YYYY-MM` to override). It refuses to overwrite an existing month and aborts if a rate moves more than 20% in a month. The repository setting "Allow GitHub Actions to create and approve pull requests" must be on for the workflow to open the PR.

## Deploy

`deploy.sh` builds the image and deploys it to Cloud Run (`khait-personal`, `us-west1`). Pull requests are gated by `.github/workflows/ci.yml`: typecheck, `data:check`, tests and the production build.

The Role cost screen also has an **Overhead** panel under the employer cost table: the location's own monthly figure, the override (if any) and the figure in use, side by side. Typing a monthly amount in USD (the overhead currency, the unit of `Scenario.overheadMonthly`) overrides it; the engine labels the line "user override" and the UI always prints it as unverified. The override is carried in the URL as `overhead=` (omitted when there is none), and switching location drops it: it was a figure for the place it was set on. Contractor models carry no overhead, so the box is disabled there and a saved override is kept for the employee view. Compare uses each location's own figure.
