import { legacyFlat } from "./jurisdictions/legacyFlat";
import { usFederal } from "./jurisdictions/usFederal";
import { registerJurisdiction } from "./registry";

registerJurisdiction(legacyFlat);
registerJurisdiction(usFederal);

export { compute } from "./compute";
export { loadDataset, DataError, type Dataset } from "../data/load";
export { todayLocal } from "./effective";
export * from "./types";
