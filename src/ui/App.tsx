import { useEffect, useMemo, useState } from "preact/hooks";
import compiled from "virtual:dataset";
import { LEVEL_IDS, LOCATION_IDS, ROLE_IDS, type LevelId, type LocationId, type ModelId, type RoleId } from "../data/ids";
import type { BandSet, ComponentRuleSet } from "../data/schema";
import { compute, hydrateDataset, todayLocal, toMajor, type BandPoint, type Result } from "../engine/browser";
import { bandRows, confidenceCounts, confidenceTag, sourcedBands } from "./bands";
import { money, pct } from "./format";
import { toUsd } from "./fx";
import { resolveInitial } from "./initial";
import { Lines } from "./Lines";
import { MODEL_LABEL, applyPatch, modelsFor, resultCopy } from "./models";
import { OverheadPanel, formatOverhead, parseOverheadText } from "./Overhead";
import { parseSearch, toSearch, type Screen, type UiState } from "./url";

const ds = hydrateDataset(compiled);
const STORE = "globalcomp";

const ROLE_LABEL: Record<RoleId, string> = {
  engineer: "Engineer",
  dataEngineer: "Data",
  devOpsEngineer: "DevOps",
  pm: "Product",
  designer: "Design",
};
const LOC_META: Record<LocationId, { flag: string; label: string }> = {
  "us-ca": { flag: "🇺🇸", label: "CA" },
  "us-ny": { flag: "🇺🇸", label: "NY" },
  "us-tx": { flag: "🇺🇸", label: "TX" },
  "us-wa": { flag: "🇺🇸", label: "WA" },
  "ca-bc": { flag: "🇨🇦", label: "BC" },
  uk: { flag: "🇬🇧", label: "UK" },
  de: { flag: "🇩🇪", label: "DE" },
  es: { flag: "🇪🇸", label: "ES" },
  pl: { flag: "🇵🇱", label: "PL" },
  lt: { flag: "🇱🇹", label: "LT" },
  sk: { flag: "🇸🇰", label: "SK" },
  ua: { flag: "🇺🇦", label: "UA" },
};

function loadInitial(): UiState {
  let stored: Partial<UiState> = {};
  try {
    stored = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<UiState>;
  } catch {
    stored = {};
  }
  return resolveInitial(parseSearch(window.location.search), stored, ds.locations);
}

export function App() {
  const [state, setState] = useState<UiState>(loadInitial);
  const [gross, setGross] = useState("");
  const [bonus, setBonus] = useState("0");
  const [size, setSize] = useState<"small" | "established">("established");
  // The override box keeps what was typed ("85." mid-entry, or an invalid "-5"); state keeps only a usable number.
  const [overheadText, setOverheadText] = useState(() => formatOverhead(state.overheadMonthly));

  useEffect(() => {
    localStorage.setItem(STORE, JSON.stringify(state));
    const qs = toSearch(state);
    if (window.location.search !== qs) history.replaceState(null, "", qs);
  }, [state]);

  useEffect(() => {
    // The override changed from outside the box (location switch dropped it, "Use location figure"): follow it.
    const p = parseOverheadText(overheadText);
    if ((p.kind === "ok" ? p.value : undefined) !== state.overheadMonthly) setOverheadText(formatOverhead(state.overheadMonthly));
  }, [state.overheadMonthly]);

  const onOverheadText = (text: string) => {
    setOverheadText(text);
    const p = parseOverheadText(text);
    // An invalid entry is not an override: the location's own figure stays in force until the box holds a number.
    setState((s) => applyPatch(s, { overheadMonthly: p.kind === "ok" ? p.value : undefined }, ds.locations));
  };

  const result = useMemo(() => {
    if (!state.role || !state.level || !state.location) return { ok: false as const, error: null as string | null };
    const custom = gross.trim() === "" ? undefined : Number(gross);
    try {
      const r = compute(
        {
          location: state.location,
          role: state.role,
          level: state.level,
          model: state.model ?? "employee",
          date: todayLocal(),
          bandPoint: custom === undefined ? (state.bandPoint ?? "p50") : undefined,
          gross: custom,
          bonusPct: Number(bonus) || 0,
          overheadMonthly: state.overheadMonthly,
          employerSize: size,
        },
        ds,
      );
      return { ok: true as const, value: r };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false as const, error: msg };
    }
  }, [state.role, state.level, state.location, state.bandPoint, state.model, state.overheadMonthly, gross, bonus, size]);

  const set = (patch: Partial<UiState>) => setState((s) => applyPatch(s, patch, ds.locations));

  return (
    <div class="app">
      <p class="purpose">What a role really costs in 12 locations — and what to pay.</p>
      <header class="top">
        <div class="brand">Global Compensation</div>
        <nav class="tabs" aria-label="Screens">
          {(["role", "compare", "about"] as Screen[]).map((s) => (
            <button type="button" class={state.screen === s ? "tab on" : "tab"} onClick={() => set({ screen: s })}>
              {s === "role" ? "Role cost" : s === "compare" ? "Compare" : "About"}
            </button>
          ))}
        </nav>
      </header>

      {state.screen === "role" && (
        <RoleCost state={state} set={set} result={result} overheadText={overheadText} onOverheadText={onOverheadText} gross={gross} setGross={setGross} bonus={bonus} setBonus={setBonus} size={size} setSize={setSize} />
      )}
      {state.screen === "compare" && <Compare state={state} set={set} />}
      {state.screen === "about" && <About />}
    </div>
  );
}

function Chips<T extends string>(props: {
  label: string;
  value?: T;
  options: { id: T; label: string; extra?: string }[];
  onChange: (id: T) => void;
  kind: "chip" | "seg";
  /** Longer labels (e.g. "FOP (group 3)") get wider cells so they stay on one line. */
  wide?: boolean;
}) {
  return (
    <div class="chip-fieldset" role="group" aria-label={props.label}>
      <div class="form-label">{props.label}</div>
      <div class={props.kind === "seg" ? "seg-control" : props.wide ? "chip-grid wide" : "chip-grid"} role="radiogroup" aria-label={props.label}>
        {props.options.map((o) => (
          <button
            type="button"
            class={props.kind === "seg" ? "seg-btn" : "chip"}
            role="radio"
            aria-checked={props.value === o.id}
            onClick={() => props.onChange(o.id)}
          >
            {o.extra ? `${o.extra} ${o.label}` : o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function RoleCost(props: {
  state: UiState;
  set: (p: Partial<UiState>) => void;
  result: { ok: true; value: Result } | { ok: false; error: string | null };
  overheadText: string;
  onOverheadText: (s: string) => void;
  gross: string;
  setGross: (s: string) => void;
  bonus: string;
  setBonus: (s: string) => void;
  size: "small" | "established";
  setSize: (s: "small" | "established") => void;
}) {
  const { state, set, result } = props;
  const offered = modelsFor(state.location ? ds.locations.get(state.location) : undefined);
  const model = state.model ?? "employee";
  const copy = resultCopy(model);
  const locOrder = ["us-ca", "us-ny", "us-tx", "us-wa", "ca-bc", "uk", "de", "es", "pl", "lt", "sk", "ua"] as LocationId[];
  const picker = (
    <>
      <Chips label="Role" kind="chip" value={state.role} onChange={(role: RoleId) => set({ role })} options={ROLE_IDS.map((id) => ({ id, label: ROLE_LABEL[id] }))} />
      <Chips label="Level" kind="seg" value={state.level} onChange={(level: LevelId) => set({ level })} options={LEVEL_IDS.map((id) => ({ id, label: id }))} />
      <Chips
        label="Location"
        kind="chip"
        value={state.location}
        onChange={(location: LocationId) => set({ location })}
        options={locOrder.map((id) => ({ id, label: LOC_META[id].label, extra: LOC_META[id].flag }))}
      />
    </>
  );
  return (
    <main class="role-cost">
      {result.ok && (
        <section class="hero-card" aria-live="polite">
          <div class="hero-label">{copy.heroLabel}</div>
          <div class="hero-value">{money(toMajor(result.value.employer.totalCost), result.value.currency)}</div>
          <div class="hero-sub">
            {copy.takeHomeLabel} <strong>{money(toMajor(result.value.employee.net), result.value.currency)}</strong> · effective tax {pct(result.value.employee.effectiveRate)}
          </div>
          <div class="hero-meta">
            {model !== "employee" && <span class="tag">{MODEL_LABEL[model]}</span>}
            <span>Band {result.value.band.point.toUpperCase()}</span>
            <span class="tag">{confidenceTag(result.value.band.confidence)}</span>
          </div>
        </section>
      )}
      {!result.ok && result.error && <p class="error" role="alert">{result.error}</p>}
      {!result.ok && !result.error && <p class="hint">Pick role, level, and location.</p>}
      {result.ok && state.role && state.level && state.location ? (
        <details class="picker">
          <summary>
            {ROLE_LABEL[state.role]} · {state.level} · {LOC_META[state.location].flag} {LOC_META[state.location].label}
          </summary>
          {picker}
        </details>
      ) : (
        picker
      )}

      {offered.length > 1 && (
        <Chips label="Employment model" kind="chip" wide value={model} onChange={(m: ModelId) => set({ model: m })} options={offered.map((id) => ({ id, label: MODEL_LABEL[id] }))} />
      )}

      {result.ok && (
        <>
          <div class="points" role="group" aria-label="Band point">
            {(["p25", "p50", "p75"] as BandPoint[]).map((p) => (
              <button type="button" class={state.bandPoint === p && !props.gross ? "on" : ""} onClick={() => { props.setGross(""); set({ bandPoint: p }); }}>
                {p.toUpperCase()}
              </button>
            ))}
          </div>
          <details class="advanced">
            <summary>Advanced</summary>
            <label>
              Custom gross
              <input type="number" min="1" value={props.gross} onInput={(e) => props.setGross((e.target as HTMLInputElement).value)} />
            </label>
            <label>
              Bonus %
              <input type="number" min="0" max="1000" value={props.bonus} onInput={(e) => props.setBonus((e.target as HTMLInputElement).value)} />
            </label>
            <label>
              Employer size
              <select value={props.size} onChange={(e) => props.setSize((e.target as HTMLSelectElement).value as "small" | "established")}>
                <option value="established">Established</option>
                <option value="small">Small</option>
              </select>
            </label>
          </details>
          {state.role && state.level && <RoleBrief role={state.role} level={state.level} />}
          {state.role && state.location && (
            <BandChart role={state.role} location={state.location} selected={state.level} currency={result.value.band.currency} />
          )}
          <Lines title={copy.taxTitle} result={result.value} />
          <Lines title={copy.companyTitle} result={result.value} employer />
          {state.location && (
            <OverheadPanel
              locationOverhead={ds.locations.get(state.location)!.overhead}
              override={state.overheadMonthly}
              line={result.value.employer.overhead}
              resultCurrency={result.value.currency}
              contractor={model !== "employee"}
              text={props.overheadText}
              onText={props.onOverheadText}
              onClear={() => props.onOverheadText("")}
            />
          )}
          {result.value.notModelled.length > 0 && copy.assumptionsTitle && <h2>{copy.assumptionsTitle}</h2>}
          {result.value.notModelled.length > 0 && (
            <ul class="notes">
              {result.value.notModelled.map((n) => (
                <li key={n.id}>
                  Not modelled — {n.label}: {n.reason}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}

function Compare(props: { state: UiState; set: (p: Partial<UiState>) => void }) {
  const { state, set } = props;
  if (!state.role || !state.level) {
    return <p class="hint">Pick a role and level on Role cost first.</p>;
  }
  const fx = ds.fx.usdPerUnit as Record<string, number>;
  const rows = LOCATION_IDS.map((location) => {
    try {
      // Compare is employee-only on purpose: a contractor in one location against employees in the rest is not like for like.
      const r = compute(
        { location, role: state.role!, level: state.level!, model: "employee", date: todayLocal(), bandPoint: state.bandPoint ?? "p50" },
        ds,
      );
      return {
        location,
        r,
        err: null as string | null,
        costUsd: toUsd(toMajor(r.employer.totalCost), r.currency, fx),
        netUsd: toUsd(toMajor(r.employee.net), r.currency, fx),
        grossUsd: toUsd(toMajor(r.gross), r.currency, fx),
      };
    } catch (e) {
      return { location, r: null, err: e instanceof Error ? e.message : String(e), costUsd: 0, netUsd: 0, grossUsd: 0 };
    }
  });
  const maxCost = Math.max(...rows.map((row) => row.costUsd), 1);
  return (
    <main>
      <p>
        {ROLE_LABEL[state.role]} {state.level} at {(state.bandPoint ?? "p50").toUpperCase()} · employee model in every location · amounts in USD
      </p>
      <table>
        <thead>
          <tr>
            <th>Location</th>
            <th>Company cost</th>
            <th>Take-home</th>
            <th>Gross</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.location} class={state.location === row.location ? "hilite" : undefined}>
              <td>
                <button type="button" class="linkish" onClick={() => set({ location: row.location, screen: "role" })}>
                  {LOC_META[row.location].flag} {ds.locations.get(row.location)?.name ?? row.location}
                </button>
              </td>
              {row.r ? (
                <>
                  <td>{money(row.costUsd, "USD")}</td>
                  <td>{money(row.netUsd, "USD")}</td>
                  <td>{money(row.grossUsd, "USD")}</td>
                  <td>
                    <div class="bar-track" aria-hidden="true">
                      <div class="bar-range" style={{ left: "0%", width: `${(100 * row.costUsd) / maxCost}%` }} />
                    </div>
                  </td>
                </>
              ) : (
                <td colSpan={4}>{row.err}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <ColChart highlight={state.location} />
    </main>
  );
}

function ColChart(props: { highlight?: LocationId }) {
  const fx = ds.fx.usdPerUnit as Record<string, number>;
  const rows = LOCATION_IDS.map((id) => {
    const loc = ds.locations.get(id);
    if (!loc) return null;
    const c = loc.costOfLiving;
    const cur = loc.currency;
    return {
      id,
      name: loc.name,
      rent: toUsd((c.rent.min + c.rent.max) / 2, cur, fx),
      meal: toUsd(c.meal, cur, fx),
      transport: toUsd(c.transport, cur, fx),
      utilities: toUsd(c.utilities, cur, fx),
    };
  }).filter((x): x is NonNullable<typeof x> => x !== null);
  const max = Math.max(...rows.flatMap((r) => [r.rent, r.meal, r.transport, r.utilities]), 1);
  return (
    <section>
      <h2>Cost of living</h2>
      <p class="notes">Monthly, converted to USD.</p>
      <table>
        <thead>
          <tr>
            <th>Location</th>
            <th>Rent (avg)</th>
            <th>Meal</th>
            <th>Transport</th>
            <th>Utilities</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} class={r.id === props.highlight ? "hilite" : undefined}>
              <td>
                {LOC_META[r.id].flag} {LOC_META[r.id].label}
              </td>
              {(["rent", "meal", "transport", "utilities"] as const).map((k) => (
                <td key={k}>
                  {money(r[k], "USD")}
                  <div class="bar-track thin" aria-hidden="true">
                    <div class="bar-range" style={{ left: "0%", width: `${(100 * r[k]) / max}%` }} />
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

type RoleCopy = { title: string; description?: string; responsibilities?: string[]; skills?: string[] };

function RoleBrief(props: { role: RoleId; level: LevelId }) {
  const copy = ds.content.roles[props.role]?.[props.level] as RoleCopy | undefined;
  if (!copy?.title) return null;
  return (
    <section class="role-brief">
      <h2>{copy.title}</h2>
      {copy.description && <p>{copy.description}</p>}
      {(copy.responsibilities?.length || copy.skills?.length) && (
        <details>
          <summary>Role expectations</summary>
          {copy.responsibilities && copy.responsibilities.length > 0 && (
            <>
              <h3>Responsibilities</h3>
              <ul>
                {copy.responsibilities.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </>
          )}
          {copy.skills && copy.skills.length > 0 && (
            <>
              <h3>Skills</h3>
              <ul>
                {copy.skills.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </>
          )}
        </details>
      )}
    </section>
  );
}

function BandChart(props: { role: RoleId; location: LocationId; selected?: LevelId; currency: string }) {
  const band = ds.bands.get(`${props.role}/${props.location}`);
  if (!band) return null;
  const rows = bandRows(band.levels);
  const max = Math.max(...rows.map((r) => r.p75), 1);
  return (
    <section>
      <h2>Salary brackets</h2>
      <p class="notes">P25–P75 base pay in {props.currency}, before bonus.</p>
      <table>
        <thead>
          <tr>
            <th>Level</th>
            <th>P25</th>
            <th>P50</th>
            <th>P75</th>
            <th>Range</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.level} class={r.level === props.selected ? "hilite" : undefined}>
              <td>{r.level}</td>
              <td>{money(r.p25, props.currency)}</td>
              <td>{money(r.p50, props.currency)}</td>
              <td>{money(r.p75, props.currency)}</td>
              <td>
                <div class="bar-track" aria-hidden="true">
                  <div class="bar-range" style={{ left: `${(100 * r.p25) / max}%`, width: `${(100 * (r.p75 - r.p25)) / max}%` }} />
                  <div class="bar-p50" style={{ left: `${(100 * r.p50) / max}%` }} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** "A, B and C" from display names; the part after the em dash, so "United States — California" reads "California". */
function nameList(ids: LocationId[]): string {
  const names = ids.map((id) => compiled.locations[id].name.split(" — ").at(-1)!);
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function About() {
  const seen = new Map<string, { name: string; url?: string; asOf: string; components: Set<string> }>();
  for (const [component, list] of Object.entries(compiled.componentRules) as [string, ComponentRuleSet[]][]) {
    for (const rs of list) {
      const key = rs.source.url ?? rs.source.name;
      const entry = seen.get(key) ?? { name: rs.source.name, url: rs.source.url, asOf: rs.source.asOf, components: new Set<string>() };
      entry.components.add(component);
      if (rs.source.asOf > entry.asOf) entry.asOf = rs.source.asOf;
      seen.set(key, entry);
    }
  }
  const taxSources = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  const itemised = LOCATION_IDS.filter((id) => compiled.locations[id].taxComponents);
  const flat = LOCATION_IDS.filter((id) => !compiled.locations[id].taxComponents);
  const flatRate = flat.length > 0 ? compiled.rules[flat[0]!]?.[0] : undefined;
  const allBands = Object.values(compiled.bands) as BandSet[];
  const counts = confidenceCounts(allBands);
  const totalBands = allBands.length;
  const sourced = sourcedBands(allBands);
  const bandSource = allBands.find((b) => b.confidence === "unverified")?.sources[0];
  const colSource = compiled.locations[LOCATION_IDS[0] ?? "us-ca"]?.costOfLiving.source;
  return (
    <main class="about">
      <h2>How these numbers are made</h2>
      <p>
        Pick a role, a level and a location. The tool adds up what that person takes home and what the company pays in total, line by line, using the
        published tax and contribution rules for that place.
      </p>
      <div class="about-grid">
        <div class="fact">
          <b>Company cost</b>
          Base pay + bonus + employer taxes and contributions + monthly overhead.
        </div>
        <div class="fact">
          <b>Take-home</b>
          Base pay + bonus − employee income tax and social contributions.
        </div>
        <div class="fact">
          <b>Salary band</b>P25 / P50 / P75 base pay for the role and level. The P50 is the default.
        </div>
        <div class="fact">
          <b>Compare</b>
          The same role and level across all 12 locations, converted to USD.
        </div>
      </div>

      {sourced.length > 0 && (
        <>
          <h2>Where the salary bands come from</h2>
          <p>
            These bands have been re-sourced from public data. {totalBands - sourced.length} others are still earlier estimates. Each band shows its confidence;
            "Low confidence" means the public data describes a whole occupation, not a level, so the split into L2–L6 is an assumption.
          </p>
          <table>
            <thead>
              <tr>
                <th>Band</th>
                <th>Source</th>
                <th>As of</th>
                <th>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {sourced.map((b) => (
                <tr key={`${b.role}/${b.location}`}>
                  <td>{ROLE_LABEL[b.role as RoleId]} · {compiled.locations[b.location as LocationId].name}</td>
                  <td>
                    {b.sources[0]!.url ? <a href={b.sources[0]!.url} target="_blank" rel="noreferrer">{b.sources[0]!.name}</a> : b.sources[0]!.name}
                  </td>
                  <td>{b.sources[0]!.asOf}</td>
                  <td>{confidenceTag(b.confidence)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {[...new Set(sourced.map((b) => b.sources[0]!.sample).filter((x): x is string => Boolean(x)))].map((sample) => (
            <p class="muted" key={sample}>{sample}</p>
          ))}
          <p class="muted">{[...new Set(sourced.map((b) => b.levelMapping).filter((x): x is string => Boolean(x)))].join(" ")}</p>
        </>
      )}

      <h2>Where the tax rules come from</h2>
      <p>{nameList(itemised)} use the official rate tables. Each table is dated and switches automatically when a new one takes effect.</p>
      <table>
        <thead>
          <tr>
            <th>Source</th>
            <th>Applies to</th>
            <th>As of</th>
          </tr>
        </thead>
        <tbody>
          {taxSources.map((s) => (
            <tr key={s.name}>
              <td>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name}</td>
              <td>{[...s.components].join(", ")}</td>
              <td>{s.asOf}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>What is simplified</h2>
      <ul>
        <li>
          <strong>Salary bands are indicative.</strong>{" "}
          {counts.unverified > 0
            ? `${counts.unverified} of ${totalBands} bands come from the tool's earlier dataset${bandSource ? ` (as of ${bandSource.asOf})` : ""} and have not yet been re-sourced from public market data; they are labelled "Indicative band".`
            : "Every band is sourced from public data."}
          {counts.low > 0 && ` ${counts.low} are built from public wage statistics for a whole occupation, with the split into levels assumed (see the band's source for the method); they are labelled "Low confidence".`}
          {" "}Use them as a starting point, not a market quote.
        </li>
        {flat.length > 0 && (
          <li>
            <strong>{flat.length === 1 ? "One location uses flat rates." : `${flat.length} locations use flat rates.`}</strong> {nameList(flat)} apply a single income-tax and
            social-security percentage{flatRate ? ` (last reviewed ${flatRate.source.asOf})` : ""} instead of full brackets.
          </li>
        )}
        <li>
          <strong>Cost of living and overhead are estimates.</strong>
          {colSource ? `Last reviewed ${colSource.asOf}. ` : ""}Cost-of-living figures are monthly; overhead is a flat monthly amount per location.
        </li>
        <li>
          <strong>One personal situation is assumed.</strong> Single filer, standard deduction, employee on payroll. Where a contractor model is offered (Poland B2B,
          Ukraine FOP) it assumes no deductible business expenses, standard contributions and VAT passed through. Dependants and other deductions are not modelled.
        </li>
        <li>
          <strong>Exchange rates are a snapshot.</strong> {ds.fx.month}, from {ds.fx.sources.map((s) => s.name.split(" — ")[0]).join(" and ")}.
        </li>
      </ul>

      <h2>What is left out on purpose</h2>
      <p>Some costs depend on the individual employer and are not calculated, such as experience-rated unemployment insurance and per-employer allowances. Where that applies, the role cost screen lists it under the breakdown.</p>

      <h2>Release notes</h2>
      <p>December 2026 — Line-by-line tax for {nameList(itemised)}; comparison across 12 locations in USD; salary brackets and role expectations.</p>
    </main>
  );
}
