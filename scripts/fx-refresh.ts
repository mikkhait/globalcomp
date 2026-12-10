/**
 * Monthly FX refresh: Frankfurter (ECB reference rates) + National Bank of
 * Ukraine -> data/fx/<yyyy-mm>.yaml. Design: section 6.4 ("Monthly FX").
 * Run by .github/workflows/fx-refresh.yml on the 1st, which opens a pull
 * request; merging that PR publishes the snapshot.
 *
 *   tsx scripts/fx-refresh.ts                      # month = current UTC month
 *   --month YYYY-MM                                # override the month
 *   --dry-run                                      # fetch + validate, write nothing
 *   --summary-file <path>                          # write the PR body (markdown)
 *   --dir <path>                                   # alternate data directory
 *
 * The snapshot is written only if every feed answered, every value parsed and
 * the result passes the same schema the app loads. A merged month is never
 * rewritten. A rate that moves more than 20% in a month, or a currency the
 * previous snapshot carried going missing, aborts the run: those are feed or
 * unit errors, not markets, and a person should look.
 *
 * Money convention: data/ holds major-unit rates, `usdPerUnit` = USD per one
 * unit of the currency, six decimals.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { parse, stringify } from "yaml";
import { FxSnapshotSchema, type FxSnapshot } from "../src/data/schema";

export const FRANKFURTER_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,CAD,PLN";
export const NBU_URL = "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=USD&json";

/** Currencies Frankfurter must supply. UAH comes from NBU. */
const ECB_CURRENCIES = ["EUR", "GBP", "CAD", "PLN"] as const;
/** Key order in the file (matches the committed 2026-12 snapshot so diffs stay aligned). */
const ORDER = ["EUR", "PLN", "UAH", "CAD", "GBP"];
/** Informational flag in the PR body (the old monthly job's 2% line). Does not gate anything. */
export const REVIEW_THRESHOLD_PCT = 2;
/** Hard stop: a one-month move this large is treated as a feed/unit error. */
export const MAX_MOVE_PCT = 20;
const DECIMALS = 6;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface FrankfurterQuote { date: string; perUsd: Record<string, number> }
export interface NbuQuote { date: string; uahPerUsd: number }
export interface DriftRow { currency: string; prev: number | undefined; next: number; changePct: number | undefined; overThreshold: boolean }

function isIso(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function positive(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

export function parseFrankfurter(json: unknown): FrankfurterQuote {
  const j = json as { base?: unknown; date?: unknown; rates?: Record<string, unknown> } | null;
  if (!j || typeof j !== "object") throw new Error("Frankfurter: response is not an object");
  if (j.base !== "USD") throw new Error(`Frankfurter: expected base USD, got ${String(j.base)}`);
  if (!isIso(j.date)) throw new Error(`Frankfurter: bad date ${String(j.date)}`);
  const perUsd: Record<string, number> = {};
  for (const c of ECB_CURRENCIES) {
    const v = j.rates?.[c];
    if (!positive(v)) throw new Error(`Frankfurter: missing or non-positive rate for ${c}`);
    perUsd[c] = v;
  }
  return { date: j.date, perUsd };
}

export function parseNbu(json: unknown): NbuQuote {
  const row = Array.isArray(json) ? (json[0] as { cc?: unknown; rate?: unknown; exchangedate?: unknown } | undefined) : undefined;
  if (!row) throw new Error("NBU: empty response");
  if (row.cc !== "USD") throw new Error(`NBU: expected USD row, got ${String(row.cc)}`);
  if (!positive(row.rate)) throw new Error(`NBU: missing or non-positive rate ${String(row.rate)}`);
  const m = typeof row.exchangedate === "string" ? /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(row.exchangedate) : null;
  const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
  if (!isIso(iso)) throw new Error(`NBU: bad date ${String(row.exchangedate)}`);
  return { date: iso, uahPerUsd: row.rate };
}

const round = (n: number) => Number(n.toFixed(DECIMALS));

export function buildSnapshot(args: { month: string; frankfurter: FrankfurterQuote; nbu: NbuQuote }): FxSnapshot {
  if (!MONTH_RE.test(args.month)) throw new Error(`bad month "${args.month}" (expected YYYY-MM)`);
  const inverted: Record<string, number> = { UAH: round(1 / args.nbu.uahPerUsd) };
  for (const c of ECB_CURRENCIES) inverted[c] = round(1 / args.frankfurter.perUsd[c]!);
  const usdPerUnit = Object.fromEntries(ORDER.map((c) => [c, inverted[c]!]));
  return FxSnapshotSchema.parse({
    month: args.month,
    usdPerUnit,
    sources: [
      {
        name: "Frankfurter API (ECB reference rates) — EUR, GBP, CAD, PLN",
        url: FRANKFURTER_URL,
        asOf: args.frankfurter.date,
        verified: true,
      },
      {
        name: "National Bank of Ukraine — UAH",
        url: NBU_URL,
        asOf: args.nbu.date,
        verified: true,
      },
    ],
  });
}

export function driftRows(prev: FxSnapshot | undefined, next: FxSnapshot): DriftRow[] {
  return Object.entries(next.usdPerUnit).map(([currency, value]) => {
    const p = prev?.usdPerUnit[currency];
    const changePct = p === undefined ? undefined : (value / p - 1) * 100;
    return { currency, prev: p, next: value, changePct, overThreshold: changePct !== undefined && Math.abs(changePct) > REVIEW_THRESHOLD_PCT };
  });
}

function assertSane(prev: FxSnapshot | undefined, next: FxSnapshot): void {
  if (!prev) return;
  for (const c of Object.keys(prev.usdPerUnit)) {
    if (next.usdPerUnit[c] === undefined) throw new Error(`previous snapshot ${prev.month} carries ${c}; this refresh does not — add it or drop it deliberately`);
  }
  for (const r of driftRows(prev, next)) {
    if (r.changePct !== undefined && Math.abs(r.changePct) > MAX_MOVE_PCT) {
      throw new Error(`${r.currency} moved ${r.changePct.toFixed(2)}% (${r.prev} -> ${r.next}), over the ${MAX_MOVE_PCT}% sanity limit; not writing`);
    }
  }
}

export function renderSummary(prev: FxSnapshot | undefined, next: FxSnapshot): string {
  const fmt = (n: number | undefined) => (n === undefined ? "—" : String(n));
  const lines = [
    `Monthly FX snapshot for **${next.month}**, fetched by \`scripts/fx-refresh.ts\`. Merging publishes it.`,
    "",
    prev ? `Compared with the previous snapshot (${prev.month}). Rows marked ⚠ moved more than ${REVIEW_THRESHOLD_PCT}%; that is a flag for the reviewer, not a failure.` : "There is no previous snapshot to compare with (no previous snapshot).",
    "",
    "| Currency | USD per unit (previous) | USD per unit (new) | Change |",
    "|---|---|---|---|",
    ...driftRows(prev, next).map((r) => `| ${r.currency} | ${fmt(r.prev)} | ${r.next} | ${r.changePct === undefined ? "—" : `${r.changePct >= 0 ? "+" : ""}${r.changePct.toFixed(2)}%${r.overThreshold ? " ⚠" : ""}`} |`),
    "",
    "Sources:",
    ...next.sources.map((s) => `- ${s.name} — as of ${s.asOf} — ${s.url}`),
    "",
    "Checked before this PR was opened: the snapshot parses against the FX schema, `npm run data:check`, `npm test`, `npm run build`.",
  ];
  return lines.join("\n") + "\n";
}

async function getJson(fetchFn: typeof fetch, url: string, what: string): Promise<unknown> {
  const res = await fetchFn(url, { signal: AbortSignal.timeout(30_000), headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${what}: HTTP ${res.status}`);
  return res.json();
}

function latestSnapshot(dir: string, before: string): FxSnapshot | undefined {
  const fxDir = join(dir, "fx");
  if (!existsSync(fxDir)) return undefined;
  const months = readdirSync(fxDir)
    .filter((f) => /^\d{4}-\d{2}\.yaml$/.test(f))
    .map((f) => f.slice(0, 7))
    .filter((m) => m < before)
    .sort();
  const last = months.at(-1);
  return last ? FxSnapshotSchema.parse(parse(readFileSync(join(fxDir, `${last}.yaml`), "utf8"))) : undefined;
}

export interface RefreshOptions { dir: string; month: string; fetchFn?: typeof fetch; dryRun?: boolean }
export interface RefreshResult { path: string; snapshot: FxSnapshot; summary: string }

export async function refresh(opts: RefreshOptions): Promise<RefreshResult> {
  const fetchFn = opts.fetchFn ?? fetch;
  if (!MONTH_RE.test(opts.month)) throw new Error(`bad month "${opts.month}" (expected YYYY-MM)`);
  const path = join(opts.dir, "fx", `${opts.month}.yaml`);
  if (existsSync(path)) throw new Error(`${path} already exists; a published month is not rewritten`);

  const [ecb, nbu] = await Promise.all([
    getJson(fetchFn, FRANKFURTER_URL, "Frankfurter"),
    getJson(fetchFn, NBU_URL, "NBU"),
  ]);
  const snapshot = buildSnapshot({ month: opts.month, frankfurter: parseFrankfurter(ecb), nbu: parseNbu(nbu) });
  const prev = latestSnapshot(opts.dir, opts.month);
  assertSane(prev, snapshot);

  if (!opts.dryRun) writeFileSync(path, stringify(snapshot, { lineWidth: 0 }));
  return { path, snapshot, summary: renderSummary(prev, snapshot) };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      month: { type: "string" },
      "dry-run": { type: "boolean" },
      "summary-file": { type: "string" },
      dir: { type: "string" },
    },
  });
  const month = values.month ?? new Date().toISOString().slice(0, 7);
  const dir = values.dir ?? join(import.meta.dirname, "..", "data");
  const out = await refresh({ dir, month, dryRun: values["dry-run"] ?? false });
  if (values["summary-file"]) writeFileSync(values["summary-file"], out.summary);
  console.log(`${values["dry-run"] ? "[dry run] would write" : "wrote"} ${out.path}`);
  console.log(out.summary);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(`fx-refresh: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  });
}
