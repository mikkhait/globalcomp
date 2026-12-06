/**
 * Validate v3/data and compile it to src/generated/dataset.json.
 *   tsx scripts/compile-data.ts            # validate + write
 *   tsx scripts/compile-data.ts --check    # validate only
 *   --dir <path>                           # alternate data directory
 * Exits 1 on any DataError; warnings go to stderr as `warning: ...`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { compileData } from "../src/data/compile";
import { DataError } from "../src/data/load";

const ROOT = join(import.meta.dirname, "..");
const { values } = parseArgs({ options: { check: { type: "boolean" }, dir: { type: "string" } } });
const dir = values.dir ?? join(ROOT, "data");

try {
  const compiled = compileData(dir);
  for (const w of compiled.warnings) console.error(`warning: ${w}`);
  if (values.check) {
    console.log(`data OK: ${Object.keys(compiled.locations).length} locations, ${Object.keys(compiled.bands).length} bands, FX ${compiled.fx.month}`);
  } else {
    const out = join(ROOT, "src/generated/dataset.json");
    mkdirSync(join(ROOT, "src/generated"), { recursive: true });
    writeFileSync(out, JSON.stringify(compiled));
    console.log(`wrote ${out}`);
  }
} catch (e) {
  if (e instanceof DataError) {
    console.error(`data error: ${e.message}`);
    process.exit(1);
  }
  throw e;
}
