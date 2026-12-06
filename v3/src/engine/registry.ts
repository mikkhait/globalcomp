import { ScenarioError, type Jurisdiction } from "./types";

const jurisdictions = new Map<string, Jurisdiction<any>>();

export function registerJurisdiction<P>(j: Jurisdiction<P>): void {
  jurisdictions.set(j.kind, j);
}

export function getJurisdiction(kind: string): Jurisdiction<any> {
  const j = jurisdictions.get(kind);
  if (!j) throw new ScenarioError("NO_JURISDICTION", `no jurisdiction registered for rule kind "${kind}"`);
  return j;
}

export function registeredKinds(): string[] {
  return [...jurisdictions.keys()];
}
