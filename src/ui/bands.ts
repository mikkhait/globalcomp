import { LEVEL_IDS, type LevelId } from "../data/ids";

export type BandPts = { p25: number; p50: number; p75: number };
export type BandRow = { level: LevelId } & BandPts;

export function bandRows(levels: Partial<Record<string, BandPts>>): BandRow[] {
  const out: BandRow[] = [];
  for (const level of LEVEL_IDS) {
    const pts = levels[level];
    if (pts) out.push({ level, ...pts });
  }
  return out;
}

export type Confidence = "unverified" | "low" | "medium" | "high";

/** The label shown next to a band. Every confidence has one: a band is never presented unflagged. */
export function confidenceTag(c: Confidence): string {
  return { unverified: "Indicative band", low: "Low confidence", medium: "Medium confidence", high: "High confidence" }[c];
}

export function confidenceCounts(bands: Iterable<{ confidence: Confidence }>): Record<Confidence, number> {
  const out: Record<Confidence, number> = { unverified: 0, low: 0, medium: 0, high: 0 };
  for (const b of bands) out[b.confidence] += 1;
  return out;
}

/** Bands that have been re-sourced from public data (everything but the earlier, unverified estimates). */
export function sourcedBands<T extends { role: string; location: string; confidence: Confidence }>(bands: Iterable<T>): T[] {
  return [...bands]
    .filter((b) => b.confidence !== "unverified")
    .sort((a, b) => `${a.role}/${a.location}`.localeCompare(`${b.role}/${b.location}`));
}
