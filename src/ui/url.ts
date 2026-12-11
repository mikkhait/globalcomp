import { LEVEL_IDS, LOCATION_IDS, MODEL_IDS, ROLE_IDS, type LevelId, type LocationId, type ModelId, type RoleId } from "../data/ids";
import type { BandPoint } from "../engine/types";

export type Screen = "role" | "compare" | "about";

export interface UiState {
  screen: Screen;
  role?: RoleId;
  level?: LevelId;
  location?: LocationId;
  bandPoint?: BandPoint;
  /** Employment model; absent or "employee" is the default. The URL only carries a contractor model. */
  model?: ModelId;
  /**
   * Monthly overhead override, in the location's overhead currency (USD today). Absent means "use the location's own
   * figure". It belongs to the location it was set for: changing location drops it (see `applyPatch`).
   */
  overheadMonthly?: number;
}

/** Links shared before locations were split by state used `?country=usa` and similar; keep them working. */
const COUNTRY_ALIASES: Record<string, LocationId> = {
  usa: "us-ca",
  canada: "ca-bc",
  uk: "uk",
  germany: "de",
  spain: "es",
  poland: "pl",
  lithuania: "lt",
  slovakia: "sk",
  ukraine: "ua",
};

const isRole = (s: string): s is RoleId => (ROLE_IDS as readonly string[]).includes(s);
const isLevel = (s: string): s is LevelId => (LEVEL_IDS as readonly string[]).includes(s);
const isLocation = (s: string): s is LocationId => (LOCATION_IDS as readonly string[]).includes(s);
const isPoint = (s: string): s is BandPoint => s === "p25" || s === "p50" || s === "p75";
const isModel = (s: string): s is ModelId => (MODEL_IDS as readonly string[]).includes(s);
/** A usable override is a plain non-negative finite number. Anything else in a link is ignored, not an error. */
const parseOverhead = (s: string | null): number | undefined => {
  if (s === null || s.trim() === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
const isScreen = (s: string): s is Screen => s === "role" || s === "compare" || s === "about";

export function parseSearch(qs: string): Partial<UiState> {
  const p = new URLSearchParams(qs.startsWith("?") ? qs.slice(1) : qs);
  const out: Partial<UiState> = {};
  const role = p.get("role");
  const level = p.get("level");
  const location = p.get("location");
  const country = p.get("country");
  const bandPoint = p.get("bandPoint");
  const screen = p.get("screen");
  const model = p.get("model");
  const overhead = parseOverhead(p.get("overhead"));
  if (role && isRole(role)) out.role = role;
  if (level && isLevel(level)) out.level = level;
  if (location && isLocation(location)) out.location = location;
  else if (country) {
    const mapped = COUNTRY_ALIASES[country];
    if (mapped) out.location = mapped;
  }
  if (bandPoint && isPoint(bandPoint)) out.bandPoint = bandPoint;
  if (screen && isScreen(screen)) out.screen = screen;
  if (model && isModel(model)) out.model = model;
  if (overhead !== undefined) out.overheadMonthly = overhead;
  return out;
}

export function toSearch(state: UiState): string {
  const p = new URLSearchParams();
  p.set("screen", state.screen);
  if (state.role) p.set("role", state.role);
  if (state.level) p.set("level", state.level);
  if (state.location) p.set("location", state.location);
  if (state.bandPoint) p.set("bandPoint", state.bandPoint);
  if (state.model && state.model !== "employee") p.set("model", state.model);
  if (state.overheadMonthly !== undefined) p.set("overhead", String(state.overheadMonthly));
  return `?${p.toString()}`;
}
