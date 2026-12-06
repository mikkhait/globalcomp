import type { BandKey, LocationId } from "./ids";
import { loadDataset } from "./load";
import type { BandSet, Content, FxSnapshot, Location, TaxRuleSet } from "./schema";

/** JSON-serialisable form of a Dataset (Maps become records; amounts stay in major units). */
export interface CompiledDataset {
  locations: Partial<Record<LocationId, Location>>;
  rules: Partial<Record<LocationId, TaxRuleSet[]>>;
  bands: Partial<Record<BandKey, BandSet>>;
  fx: FxSnapshot;
  content: Content;
  warnings: string[];
}

export function compileData(dir: string): CompiledDataset {
  const ds = loadDataset(dir);
  return {
    locations: Object.fromEntries(ds.locations),
    rules: Object.fromEntries(ds.rules),
    bands: Object.fromEntries(ds.bands),
    fx: ds.fx,
    content: ds.content,
    warnings: ds.warnings,
  };
}
