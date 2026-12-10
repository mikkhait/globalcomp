/**
 * FX refresh: Frankfurter (ECB) + NBU -> data/fx/<yyyy-mm>.yaml.
 * Network is never touched: every test injects a fake fetch.
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { FxSnapshotSchema } from "../../src/data/schema";
import {
  FRANKFURTER_URL,
  NBU_URL,
  buildSnapshot,
  driftRows,
  parseFrankfurter,
  parseNbu,
  refresh,
  renderSummary,
} from "../../scripts/fx-refresh";

// Shapes captured from the live endpoints on 2026-12-08 (values rounded for the fixture).
const FRANKFURTER = { amount: 1.0, base: "USD", date: "2026-12-08", rates: { CAD: 1.4262, EUR: 0.922, GBP: 0.76978, PLN: 4.1013 } };
const NBU = [{ r030: 840, txt: "Долар США", rate: 45.0266, cc: "USD", exchangedate: "09.12.2026", special: "N" }];

const PREV = {
  month: "2026-11",
  usdPerUnit: { EUR: 1.1, PLN: 0.25, UAH: 0.0223, CAD: 0.7, GBP: 1.32 },
  sources: [{ name: "x", asOf: "2026-11-01", verified: true }],
};

function fakeFetch(map: Record<string, unknown>, status = 200): typeof fetch {
  return (async (url: string | URL | Request) => {
    const body = map[String(url)];
    if (body === undefined) throw new Error(`unexpected fetch ${String(url)}`);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}

function dataDir(withPrev = true): string {
  const dir = mkdtempSync(join(tmpdir(), "gc-fx-"));
  mkdirSync(join(dir, "fx"));
  if (withPrev) writeFileSync(join(dir, "fx", "2026-11.yaml"), JSON.stringify(PREV)); // JSON is valid YAML
  return dir;
}

describe("parseFrankfurter", () => {
  it("accepts the live shape", () => {
    const r = parseFrankfurter(FRANKFURTER);
    expect(r.date).toBe("2026-12-08");
    expect(r.perUsd.EUR).toBe(0.922);
  });
  it("rejects a missing currency, a non-positive rate, a wrong base and a bad date", () => {
    expect(() => parseFrankfurter({ ...FRANKFURTER, rates: { EUR: 0.9 } })).toThrow(/GBP/);
    expect(() => parseFrankfurter({ ...FRANKFURTER, rates: { ...FRANKFURTER.rates, EUR: 0 } })).toThrow(/EUR/);
    expect(() => parseFrankfurter({ ...FRANKFURTER, base: "EUR" })).toThrow(/base/);
    expect(() => parseFrankfurter({ ...FRANKFURTER, date: "08/12/2026" })).toThrow(/date/);
    expect(() => parseFrankfurter(null)).toThrow();
  });
});

describe("parseNbu", () => {
  it("converts DD.MM.YYYY to ISO and returns UAH per USD", () => {
    expect(parseNbu(NBU)).toEqual({ date: "2026-12-09", uahPerUsd: 45.0266 });
  });
  it("rejects the wrong currency, a bad date and a non-positive rate", () => {
    expect(() => parseNbu([{ ...NBU[0], cc: "EUR" }])).toThrow(/USD/);
    expect(() => parseNbu([{ ...NBU[0], exchangedate: "2026-12-09" }])).toThrow(/date/);
    expect(() => parseNbu([{ ...NBU[0], exchangedate: "31.02.2026" }])).toThrow(/date/);
    expect(() => parseNbu([{ ...NBU[0], rate: -1 }])).toThrow(/rate/);
    expect(() => parseNbu([])).toThrow();
  });
});

describe("buildSnapshot", () => {
  const snap = buildSnapshot({ month: "2026-12", frankfurter: parseFrankfurter(FRANKFURTER), nbu: parseNbu(NBU) });

  it("inverts quotes into USD per unit and passes the schema", () => {
    expect(FxSnapshotSchema.safeParse(snap).success).toBe(true);
    expect(snap.usdPerUnit.EUR).toBeCloseTo(1 / 0.922, 5);
    expect(snap.usdPerUnit.PLN).toBeCloseTo(1 / 4.1013, 5);
    expect(snap.usdPerUnit.UAH).toBeCloseTo(1 / 45.0266, 5);
  });
  it("keeps six decimals so UAH is not flattened to 0.0222", () => {
    expect(snap.usdPerUnit.UAH).toBe(0.022209);
  });
  it("records both sources with the feed's own as-of dates", () => {
    expect(snap.sources.map((s) => [s.url, s.asOf, s.verified])).toEqual([
      [FRANKFURTER_URL, "2026-12-08", true],
      [NBU_URL, "2026-12-09", true],
    ]);
  });
  it("rejects a malformed month", () => {
    expect(() => buildSnapshot({ month: "2026-13", frankfurter: parseFrankfurter(FRANKFURTER), nbu: parseNbu(NBU) })).toThrow(/month/);
  });
});

describe("driftRows / renderSummary", () => {
  const snap = buildSnapshot({ month: "2026-12", frankfurter: parseFrankfurter(FRANKFURTER), nbu: parseNbu(NBU) });
  it("reports per-currency change against the previous month and flags >2%", () => {
    const rows = driftRows(PREV as never, snap);
    const eur = rows.find((r) => r.currency === "EUR")!;
    expect(eur.prev).toBe(1.1);
    expect(eur.changePct).toBeCloseTo((1 / 0.922 / 1.1 - 1) * 100, 3); // snapshot value is rounded to 6dp
    expect(eur.overThreshold).toBe(false); // -1.4%
    expect(rows.find((r) => r.currency === "PLN")!.overThreshold).toBe(true); // 0.24383 vs 0.25 = -2.5%
    expect(rows.find((r) => r.currency === "UAH")!.overThreshold).toBe(false); // 0.022209 vs 0.0223 = -0.4%
  });
  it("summary names both sources and says merging publishes", () => {
    const md = renderSummary(PREV as never, snap);
    expect(md).toContain("Frankfurter");
    expect(md).toContain("National Bank of Ukraine");
    expect(md).toMatch(/merging publishes/i);
    expect(md).toContain("2026-11");
  });
  it("renders without a previous snapshot", () => {
    expect(renderSummary(undefined, snap)).toContain("no previous snapshot");
  });
});

describe("refresh", () => {
  const net = { [FRANKFURTER_URL]: FRANKFURTER, [NBU_URL]: NBU };

  it("writes data/fx/<month>.yaml that parses against the schema", async () => {
    const dir = dataDir();
    const out = await refresh({ dir, month: "2026-12", fetchFn: fakeFetch(net) });
    expect(out.path).toBe(join(dir, "fx", "2026-12.yaml"));
    const onDisk = FxSnapshotSchema.parse(parse(readFileSync(out.path, "utf8")));
    expect(onDisk.month).toBe("2026-12");
    expect(Object.keys(onDisk.usdPerUnit).sort()).toEqual(["CAD", "EUR", "GBP", "PLN", "UAH"]);
    expect(readdirSync(join(dir, "fx")).sort()).toEqual(["2026-11.yaml", "2026-12.yaml"]);
  });

  it("is a no-op error when the month already exists (a merged snapshot is never rewritten)", async () => {
    const dir = dataDir();
    await refresh({ dir, month: "2026-12", fetchFn: fakeFetch(net) });
    await expect(refresh({ dir, month: "2026-12", fetchFn: fakeFetch(net) })).rejects.toThrow(/already exists/);
  });

  it("writes nothing when a feed is down", async () => {
    const dir = dataDir();
    await expect(refresh({ dir, month: "2026-12", fetchFn: fakeFetch(net, 503) })).rejects.toThrow(/503/);
    expect(readdirSync(join(dir, "fx"))).toEqual(["2026-11.yaml"]);
  });

  it("writes nothing when a feed returns garbage", async () => {
    const dir = dataDir();
    const bad = { ...net, [FRANKFURTER_URL]: { rates: {} } };
    await expect(refresh({ dir, month: "2026-12", fetchFn: fakeFetch(bad) })).rejects.toThrow();
    expect(readdirSync(join(dir, "fx"))).toEqual(["2026-11.yaml"]);
  });

  it("refuses a >20% move against the previous month (likely a unit or feed error)", async () => {
    const dir = dataDir();
    const wild = { ...net, [NBU_URL]: [{ ...NBU[0], rate: 90 }] }; // UAH 0.0223 -> 0.0111
    await expect(refresh({ dir, month: "2026-12", fetchFn: fakeFetch(wild) })).rejects.toThrow(/UAH.*20%/);
    expect(readdirSync(join(dir, "fx"))).toEqual(["2026-11.yaml"]);
  });

  it("refuses to drop a currency the previous snapshot carried", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gc-fx-"));
    mkdirSync(join(dir, "fx"));
    writeFileSync(join(dir, "fx", "2026-11.yaml"), JSON.stringify({ ...PREV, usdPerUnit: { ...PREV.usdPerUnit, CZK: 0.04 } }));
    await expect(refresh({ dir, month: "2026-12", fetchFn: fakeFetch(net) })).rejects.toThrow(/CZK/);
  });

  it("dry run writes nothing", async () => {
    const dir = dataDir();
    const out = await refresh({ dir, month: "2026-12", fetchFn: fakeFetch(net), dryRun: true });
    expect(out.snapshot.month).toBe("2026-12");
    expect(readdirSync(join(dir, "fx"))).toEqual(["2026-11.yaml"]);
  });

  it("works with no previous snapshot", async () => {
    const dir = dataDir(false);
    const out = await refresh({ dir, month: "2026-12", fetchFn: fakeFetch(net) });
    expect(out.summary).toContain("no previous snapshot");
  });
});
