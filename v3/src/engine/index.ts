import { legacyFlat } from "./jurisdictions/legacyFlat";
import { usCa } from "./jurisdictions/usCa";
import { usFederal } from "./jurisdictions/usFederal";
import { usNy } from "./jurisdictions/usNy";
import { registerJurisdiction } from "./registry";

registerJurisdiction(legacyFlat);
registerJurisdiction(usFederal);
registerJurisdiction(usCa);
registerJurisdiction(usNy);

export { compute } from "./compute";
export { loadDataset, DataError, type Dataset } from "../data/load";
export { todayLocal } from "./effective";
export * from "./types";
