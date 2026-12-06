import { legacyFlat } from "./jurisdictions/legacyFlat";
import { registerJurisdiction } from "./registry";

registerJurisdiction(legacyFlat);

export { compute } from "./compute";
export { loadDataset, DataError, type Dataset } from "../data/load";
export { todayLocal } from "./effective";
export * from "./types";
