export const LOCATION_IDS = ["us-ca", "us-ny", "us-tx", "us-wa", "uk", "de", "es", "pl", "lt", "sk", "ca-bc", "ua"] as const;
export const ROLE_IDS = ["engineer", "dataEngineer", "devOpsEngineer", "pm", "designer"] as const;
/** Employment models beyond "employee". Each is available only where a location lists it under `models`. */
export const CONTRACTOR_MODEL_IDS = ["b2b", "fop"] as const;
export const MODEL_IDS = ["employee", ...CONTRACTOR_MODEL_IDS] as const;
export const LEVEL_IDS = ["L2", "L3", "L4", "L5", "L6"] as const;

export type ContractorModelId = (typeof CONTRACTOR_MODEL_IDS)[number];
export type ModelId = (typeof MODEL_IDS)[number];
export type LocationId = (typeof LOCATION_IDS)[number];
export type RoleId = (typeof ROLE_IDS)[number];
export type LevelId = (typeof LEVEL_IDS)[number];
export type BandKey = `${RoleId}/${LocationId}`;
