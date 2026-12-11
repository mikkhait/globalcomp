import type { LocationId } from "../data/ids";
import { applyPatch, type LocationModels } from "./models";
import type { UiState } from "./url";

/**
 * The starting state: what the link says, falling back to what this browser last stored.
 *
 * A link that names a location owns the whole scenario for that location. A stored contractor model or a stored
 * overhead override was set for some other place, so neither leaks onto a link that names its own location.
 */
export function resolveInitial(url: Partial<UiState>, stored: Partial<UiState>, locations: ReadonlyMap<LocationId, LocationModels>): UiState {
  const location = url.location ?? stored.location;
  const model = url.location ? url.model : (url.model ?? stored.model);
  const overheadMonthly = url.location ? url.overheadMonthly : (url.overheadMonthly ?? stored.overheadMonthly);
  return applyPatch(
    {
      screen: url.screen ?? stored.screen ?? "role",
      role: url.role ?? stored.role,
      level: url.level ?? stored.level,
      location,
      bandPoint: url.bandPoint ?? stored.bandPoint ?? "p50",
      model,
      overheadMonthly,
    },
    {},
    locations,
  );
}
