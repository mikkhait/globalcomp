import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compileData } from "../../src/data/compile";

const ROOT = join(import.meta.dirname, "../..");
const DATA = join(ROOT, "data");
const TSX = join(ROOT, "node_modules/.bin/tsx");
const CLI = join(ROOT, "scripts/compile-data.ts");

describe("compileData", () => {
  it("produces a JSON-serialisable dataset that round-trips unchanged", () => {
    const compiled = compileData(DATA);
    expect(JSON.parse(JSON.stringify(compiled))).toEqual(compiled);
    expect(Object.keys(compiled.locations)).toHaveLength(12);
    expect(Object.keys(compiled.bands)).toHaveLength(60);
    expect(compiled.fx.month).toBe("2026-12");
    expect(compiled.warnings).toHaveLength(2);
  });
});

describe("compile-data CLI", () => {
  it("--check passes on the migrated data and prints the two known warnings", () => {
    const r = spawnSync(TSX, [CLI, "--check"], { encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(r.stderr.match(/^warning:/gm)).toHaveLength(2);
  });

  it("--check exits 1 and names the missing band", () => {
    const dir = mkdtempSync(join(tmpdir(), "gc-compile-"));
    cpSync(DATA, dir, { recursive: true });
    rmSync(join(dir, "bands/designer/lt.yaml"));
    const r = spawnSync(TSX, [CLI, "--check", "--dir", dir], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("designer/lt");
  });
});
