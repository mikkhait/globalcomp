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
