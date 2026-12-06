export const LOCATION_IDS = ["us-ca", "us-ny", "us-tx", "us-wa", "uk", "de", "es", "pl", "lt", "sk", "ca-bc", "ua"] as const;
export const ROLE_IDS = ["engineer", "dataEngineer", "devOpsEngineer", "pm", "designer"] as const;
export const LEVEL_IDS = ["L2", "L3", "L4", "L5", "L6"] as const;

export type LocationId = (typeof LOCATION_IDS)[number];
export type RoleId = (typeof ROLE_IDS)[number];
export type LevelId = (typeof LEVEL_IDS)[number];
export type BandKey = `${RoleId}/${LocationId}`;
