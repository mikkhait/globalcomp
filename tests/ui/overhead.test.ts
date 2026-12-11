import { join } from "node:path";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import type { LocationId } from "../../src/data/ids";
import { loadDataset } from "../../src/data/load";
import { compute } from "../../src/engine/compute";
import "../../src/engine/registerAll";
import { toMajor } from "../../src/engine/money";
import type { Result, Scenario } from "../../src/engine/types";
import { resolveInitial } from "../../src/ui/initial";
import { Lines } from "../../src/ui/Lines";
import { applyPatch } from "../../src/ui/models";
import { OverheadPanel, formatOverhead, parseOverheadText } from "../../src/ui/Overhead";
import { parseSearch, toSearch, type UiState } from "../../src/ui/url";

// The real dataset and the real engine: these tests fail if the UI and the engine disagree about the override.
const ds = loadDataset(join(import.meta.dirname, "../../data"));
const DATE = "2026-12-10";

const start: UiState = { screen: "role", role: "engineer", level: "L4", location: "de", bandPoint: "p50", model: "employee" };

function run(state: UiState): Result {
  const s: Scenario = {
    location: state.location!,
    role: state.role!,
    level: state.level!,
    model: state.model ?? "employee",
    date: DATE,
    bandPoint: state.bandPoint,
    overheadMonthly: state.overheadMonthly,
  };
  return compute(s, ds);
}

const apply = (s: UiState, p: Partial<UiState>) => applyPatch(s, p, ds.locations);

function panelFor(state: UiState, text = formatOverhead(state.overheadMonthly)): string {
  const loc = ds.locations.get(state.location!)!;
  const result = run(state);
  return render(
    h(OverheadPanel, {
      locationOverhead: loc.overhead,
      override: state.overheadMonthly,
      line: result.employer.overhead,
      resultCurrency: result.currency,
      contractor: (state.model ?? "employee") !== "employee",
      text,
      onText: () => {},
      onClear: () => {},
    }),
  );
}

describe("overhead override in the URL", () => {
  it("round-trips through toSearch / parseSearch", () => {
    const s: UiState = { ...start, overheadMonthly: 1200 };
    expect(toSearch(s)).toContain("overhead=1200");
    expect(parseSearch(toSearch(s)).overheadMonthly).toBe(1200);
  });

  it("round-trips a fractional override and zero", () => {
    expect(parseSearch(toSearch({ ...start, overheadMonthly: 999.5 })).overheadMonthly).toBe(999.5);
    expect(parseSearch(toSearch({ ...start, overheadMonthly: 0 })).overheadMonthly).toBe(0);
  });

  it("leaves the URL unchanged when there is no override, so existing links stay identical", () => {
    expect(toSearch(start)).not.toContain("overhead");
  });

  it("ignores a malformed, empty or negative value rather than throwing", () => {
    for (const bad of ["", "abc", "-5", "Infinity", "NaN", "1e999"]) {
      expect(parseSearch(`?overhead=${bad}`).overheadMonthly, bad).toBeUndefined();
    }
  });
});

describe("a reload restores the override from the URL", () => {
  it("restores the same override and the same cost", () => {
    const before: UiState = { ...start, overheadMonthly: 1200 };
    const reloaded = resolveInitial(parseSearch(toSearch(before)), {}, ds.locations);
    expect(reloaded.overheadMonthly).toBe(1200);
    expect(reloaded.location).toBe("de");
    expect(run(reloaded).employer.totalCost).toBe(run(before).employer.totalCost);
    // And it is a real override: it differs from the location's own figure.
    expect(run(reloaded).employer.totalCost).not.toBe(run({ ...start }).employer.totalCost);
  });

  it("a link that names a location owns the override: a stored one for another place does not leak on", () => {
    const stored = { ...start, location: "pl" as LocationId, overheadMonthly: 2000 };
    const fromLink = resolveInitial(parseSearch("?screen=role&role=engineer&level=L4&location=de"), stored, ds.locations);
    expect(fromLink.location).toBe("de");
    expect(fromLink.overheadMonthly).toBeUndefined();
  });

  it("restores a stored override when the link names no location", () => {
    const stored = { ...start, overheadMonthly: 1500 };
    expect(resolveInitial(parseSearch(""), stored, ds.locations).overheadMonthly).toBe(1500);
  });

  it("a link's own override wins over a stored one", () => {
    const stored = { ...start, overheadMonthly: 1500 };
    expect(resolveInitial(parseSearch("?location=de&overhead=700"), stored, ds.locations).overheadMonthly).toBe(700);
  });
});

describe("switching location drops the override", () => {
  const withOverride = { ...start, overheadMonthly: 1200 };

  it("drops it when the location changes", () => {
    const next = apply(withOverride, { location: "pl" });
    expect(next.location).toBe("pl");
    expect(next.overheadMonthly).toBeUndefined();
    expect(toSearch(next)).not.toContain("overhead");
  });

  it("keeps it when the same location is chosen again", () => {
    expect(apply(withOverride, { location: "de" }).overheadMonthly).toBe(1200);
  });

  it("keeps it when other fields change", () => {
    expect(apply(withOverride, { level: "L5", bandPoint: "p75", model: "employee" }).overheadMonthly).toBe(1200);
  });

  it("keeps an override that is set in the same patch as the location change", () => {
    expect(apply(withOverride, { location: "pl", overheadMonthly: 900 }).overheadMonthly).toBe(900);
  });

  it("can set and clear the override", () => {
    const set = apply(start, { overheadMonthly: 400 });
    expect(set.overheadMonthly).toBe(400);
    expect(apply(set, { overheadMonthly: undefined }).overheadMonthly).toBeUndefined();
  });
});

describe("the input text", () => {
  it("reads a number, an empty box, and invalid input apart", () => {
    expect(parseOverheadText("1200")).toEqual({ kind: "ok", value: 1200 });
    expect(parseOverheadText(" 99.5 ")).toEqual({ kind: "ok", value: 99.5 });
    expect(parseOverheadText("0")).toEqual({ kind: "ok", value: 0 });
    expect(parseOverheadText("")).toEqual({ kind: "empty" });
    expect(parseOverheadText("   ")).toEqual({ kind: "empty" });
    for (const bad of ["-1", "abc", "1e999"]) expect(parseOverheadText(bad).kind, bad).toBe("invalid");
  });

  it("formats an override back into the box", () => {
    expect(formatOverhead(undefined)).toBe("");
    expect(formatOverhead(1200)).toBe("1200");
    expect(formatOverhead(99.5)).toBe("99.5");
  });
});

describe("the overhead line reads as an unverified user override", () => {
  const rowOf = (html: string) => html.slice(html.indexOf('data-line="overhead"'));

  it("labels the line 'user override' and unverified when an override is active", () => {
    const html = render(h(Lines, { title: "Employer", result: run({ ...start, overheadMonthly: 1200 }), employer: true }));
    const row = rowOf(html);
    expect(row).toContain("user override");
    expect(row.toLowerCase()).toContain("unverified");
  });

  it("does not say 'user override' on the location's own figure, and that one stays unverified too", () => {
    const html = render(h(Lines, { title: "Employer", result: run(start), employer: true }));
    const row = rowOf(html);
    expect(row).not.toContain("user override");
    expect(row.toLowerCase()).toContain("unverified");
  });

  it("shows the override's annual amount in the location currency, as before", () => {
    const r = run({ ...start, overheadMonthly: 1200 });
    const plain = run(start);
    expect(toMajor(r.employer.overhead.amount)).toBeGreaterThan(toMajor(plain.employer.overhead.amount));
    const html = render(h(Lines, { title: "Employer", result: r, employer: true }));
    expect(html).toContain("€"); // Germany is shown in EUR; USD input is converted, not shown raw
  });
});

describe("the override panel", () => {
  it("shows the location's own figure and says no override is in play", () => {
    const html = panelFor(start);
    expect(html).toContain("$850");
    expect(html).toMatch(/Location(&#39;|')s own figure/);
    expect(html).toContain("No override");
    expect(html).not.toContain("user override");
  });

  it("with an override shows the location's figure, the override, and the figure used, side by side", () => {
    const html = panelFor({ ...start, overheadMonthly: 1200 });
    expect(html).toContain("$850"); // location's own figure still shown
    expect(html).toContain("$1,200"); // override and effective figure
    expect(html).toContain("user override");
    expect(html.toLowerCase()).toContain("unverified");
    expect(html).toContain("Use location figure"); // a way back
  });

  it("keeps cents on a fractional override instead of rounding it away", () => {
    const html = panelFor({ ...start, overheadMonthly: 1200.5 });
    expect(html).toContain("$1,200.50");
    expect(html).not.toContain("$1,201");
  });

  it("states the currency of the input, and says the table converts it when the location differs", () => {
    const html = panelFor({ ...start, overheadMonthly: 1200 });
    expect(html).toContain("(USD)");
    expect(html).toMatch(/converted to EUR/);
    expect(panelFor({ ...start, location: "us-ca", overheadMonthly: 1200 })).not.toMatch(/converted to/);
  });

  it("puts the typed text in the input and does not hide an invalid entry", () => {
    const html = panelFor(start, "-5");
    expect(html).toContain('value="-5"');
    expect(html).toMatch(/0 or more/);
  });

  it("for a contractor model the input is disabled and says why", () => {
    const html = panelFor({ ...start, location: "pl", model: "b2b", overheadMonthly: 1200 });
    expect(html).toContain("disabled");
    expect(html).toMatch(/no overhead/i);
    expect(html).not.toContain("user override"); // the engine ignores the override here, so the page must not claim one
  });
});
