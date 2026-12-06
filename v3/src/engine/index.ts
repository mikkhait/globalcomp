import { caBc } from "./jurisdictions/caBc";
import { caFederal } from "./jurisdictions/caFederal";
import { legacyFlat } from "./jurisdictions/legacyFlat";
import { usCa } from "./jurisdictions/usCa";
import { usFederal } from "./jurisdictions/usFederal";
import { usNy } from "./jurisdictions/usNy";
import { usTx } from "./jurisdictions/usTx";
import { usWa } from "./jurisdictions/usWa";
import { uk } from "./jurisdictions/uk";
import { registerJurisdiction } from "./registry";

registerJurisdiction(legacyFlat);
registerJurisdiction(usFederal);
registerJurisdiction(usCa);
registerJurisdiction(usNy);
registerJurisdiction(usTx);
registerJurisdiction(usWa);
registerJurisdiction(caFederal);
registerJurisdiction(caBc);
registerJurisdiction(uk);

export { compute } from "./compute";
export { loadDataset, DataError, type Dataset } from "../data/load";
export { todayLocal } from "./effective";
export * from "./types";
