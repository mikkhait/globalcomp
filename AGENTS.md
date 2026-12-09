# GlobalComp — notes for agents

A static site: data in YAML, a pure TypeScript engine, a Preact UI. Read `README.md` for layout and commands.

## Rules that are easy to break

- **Unverified stays labelled.** A source with `verified: false` must say `unverified` in its `name` (`tests/data/dataset.test.ts` enforces it). Never remove the label to make a number look settled.
- **Data is public.** Bands come from public data only; no private figures, no secrets, no personal records in the repo.
- **Product calls are not code calls.** What "fair pay" means, how bonus and overhead are treated, and what a published number is allowed to claim are decided by the owner, not in a pull request.
- **Do not edit a band to make a test pass.** Band rules live in `tests/data/bands.test.ts`; known exceptions are registered there, and fixing one means re-sourcing it.
- **Money is integer minor units** in the engine (`src/engine/money.ts`); convert only at the edges.

## Working

- Run `npm run typecheck`, `npm run data:check` and `npm test` and `npm run build` before opening a pull request; CI runs the same four.
- New tax behaviour needs a golden test in `tests/golden/` with the source of the expected number in a comment.
- Add a tax jurisdiction by registering it in `src/engine/registerAll.ts` and adding dated component files under `data/tax/components/`.
