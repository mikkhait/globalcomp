import type { BandKey, LocationId } from "./ids";
import { loadDataset } from "./load";
import type { BandSet, ComponentRuleSet, Content, FxSnapshot, Location, TaxRuleSet } from "./schema";

/** JSON-serialisable form of a Dataset (Maps become records; amounts stay in major units). */
export interface CompiledDataset {
  locations: Partial<Record<LocationId, Location>>;
  rules: Partial<Record<LocationId, TaxRuleSet[]>>;
  componentRules: Record<string, ComponentRuleSet[]>;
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
    componentRules: Object.fromEntries(ds.componentRules),
    bands: Object.fromEntries(ds.bands),
    fx: ds.fx,
    content: ds.content,
    warnings: ds.warnings,
  };
}

/** Every component rule set's params must satisfy its jurisdiction's schema. Returns error messages. */
export function checkComponentParams(
  compiled: CompiledDataset,
  schemaFor: (kind: string) => { safeParse(x: unknown): { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } } | undefined,
): string[] {
  const errors: string[] = [];
  for (const [component, list] of Object.entries(compiled.componentRules)) {
    for (const rs of list) {
      const schema = schemaFor(rs.kind);
      const file = `tax/components/${component}/${rs.effectiveFrom}.yaml`;
      if (!schema) {
        errors.push(`${file}: no jurisdiction registered for kind "${rs.kind}"`);
        continue;
      }
      const r = schema.safeParse(rs.params);
      if (!r.success) errors.push(`${file}: ${r.error!.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    }
  }
  return errors;
}
