/**
 * Validate the data directory: schemas, cross-file rules, band rules and tax
 * component parameters. The app compiles the same data at build time.
 *   tsx scripts/check-data.ts
 *   --dir <path>      alternate data directory
 * Exits 1 on any DataError; warnings go to stderr as `warning: ...`.
 */
import { join } from "node:path";
import { parseArgs } from "node:util";
import { checkComponentParams, compileData } from "../src/data/compile";
import "../src/engine/index";
import { getJurisdiction, registeredKinds } from "../src/engine/registry";
import { DataError } from "../src/data/load";

const ROOT = join(import.meta.dirname, "..");
const { values } = parseArgs({ options: { dir: { type: "string" } } });
const dir = values.dir ?? join(ROOT, "data");

try {
  const compiled = compileData(dir);
  for (const w of compiled.warnings) console.error(`warning: ${w}`);
  const paramErrors = checkComponentParams(compiled, (kind) =>
    registeredKinds().includes(kind) ? (getJurisdiction(kind).params ?? { safeParse: () => ({ success: true }) }) : undefined,
  );
  if (paramErrors.length) {
    for (const e of paramErrors) console.error(`data error: ${e}`);
    process.exit(1);
  }
  console.log(`data OK: ${Object.keys(compiled.locations).length} locations, ${Object.keys(compiled.bands).length} bands, FX ${compiled.fx.month}`);
} catch (e) {
  if (e instanceof DataError) {
    console.error(`data error: ${e.message}`);
    process.exit(1);
  }
  throw e;
}
