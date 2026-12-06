/** Texas: no personal income tax; employer state unemployment tax only. */
import { z } from "zod";
import type { Minor } from "../money";
import type { Jurisdiction, RulesFor } from "../types";
import { capped, CappedRate, lineMaker, workersCompNotModelled } from "./usStates";

export const UsTxParams = z.object({ ui: CappedRate });
export type UsTxParams = z.infer<typeof UsTxParams>;

export const usTx: Jurisdiction<UsTxParams> = {
  kind: "us-tx",
  params: UsTxParams,
  employee(gross: Minor, rules: RulesFor<UsTxParams>) {
    const line = lineMaker(rules.source);
    return {
      incomeTax: [],
      social: [],
      employer: [line("tx-ui", "Texas unemployment tax (entry-level rate)", capped(gross, rules.params.ui))],
      notModelled: [workersCompNotModelled("tx-workers-comp", "Texas", "elective in Texas (employers may be non-subscribers); private insurance, no published rate")],
    };
  },
};
