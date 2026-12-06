import type { BandKey, LocationId } from "./ids";
import type { CompiledDataset } from "./compile";
import type { Dataset } from "./load";

function mapFrom<K extends string, V>(rec: Partial<Record<K, V>>): Map<K, V> {
  const m = new Map<K, V>();
  for (const [k, v] of Object.entries(rec) as [K, V | undefined][]) {
    if (v !== undefined) m.set(k, v);
  }
  return m;
}

/** Rebuild the engine Dataset from compiled JSON (browser-safe, no fs). */
export function hydrateDataset(c: CompiledDataset): Dataset {
  return {
    locations: mapFrom(c.locations),
    rules: mapFrom(c.rules),
    componentRules: new Map(Object.entries(c.componentRules)),
    bands: mapFrom(c.bands as Partial<Record<BandKey, NonNullable<CompiledDataset["bands"][BandKey]>>>),
    fx: c.fx,
    content: c.content,
    warnings: c.warnings,
  };
}

export type { CompiledDataset, Dataset, LocationId };
