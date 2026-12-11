import { CONTRACTOR_MODEL_IDS, type LocationId, type ModelId } from "../data/ids";
import type { UiState } from "./url";

/** The part of a location the model control needs: which contractor models it lists under `models:`. */
export interface LocationModels {
  models?: Partial<Record<(typeof CONTRACTOR_MODEL_IDS)[number], unknown>>;
}

/** Models a location offers, employee first. A location that lists no contractor model returns just ["employee"]. */
export function modelsFor(loc: LocationModels | undefined): ModelId[] {
  return ["employee", ...CONTRACTOR_MODEL_IDS.filter((m) => loc?.models?.[m] !== undefined)];
}

export const MODEL_LABEL: Record<ModelId, string> = {
  employee: "Employee",
  b2b: "B2B (JDG)",
  fop: "FOP (group 3)",
};

/**
 * Apply a change to the scenario state and make the model consistent with the location: a model the
 * location does not list (or an unknown stored value, or no location yet) becomes "employee". This is
 * the one place that rule lives, so switching location, loading a link and restoring storage agree.
 *
 * The overhead override follows the same shape: it is a figure for the location it was set on, so a patch that
 * moves to a different location drops it, unless the same patch sets one explicitly.
 */
export function applyPatch(state: UiState, patch: Partial<UiState>, locations: ReadonlyMap<LocationId, LocationModels>): UiState {
  const next = { ...state, ...patch };
  if (patch.location !== undefined && patch.location !== state.location && !("overheadMonthly" in patch)) {
    next.overheadMonthly = undefined;
  }
  const offered = modelsFor(next.location ? locations.get(next.location) : undefined);
  const wanted = next.model ?? "employee";
  return { ...next, model: offered.includes(wanted) ? wanted : "employee" };
}

export interface ResultCopy {
  heroLabel: string;
  takeHomeLabel: string;
  /** Heading of the table of the person's own taxes and contributions. */
  taxTitle: string;
  /** Heading of the table of what the company pays on top. */
  companyTitle: string;
  /** Heading above the engine's `notModelled` list; only contractor results carry assumptions worth a heading. */
  assumptionsTitle?: string;
}

/** Wording for a result. A contractor's figures must never read as an employee's. */
export function resultCopy(model: ModelId): ResultCopy {
  if (model === "employee") {
    return { heroLabel: "Annual cost to the company", takeHomeLabel: "Take-home", taxTitle: "Employee", companyTitle: "Employer" };
  }
  return {
    heroLabel: "Annual invoice — the company's whole cost",
    takeHomeLabel: "Contractor's own net, after their taxes",
    taxTitle: "Contractor's own taxes and contributions",
    companyTitle: "Company side — nothing on top of the invoice",
    assumptionsTitle: "Assumptions behind the contractor figures",
  };
}
