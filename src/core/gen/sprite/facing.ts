export const FACINGS = ["front", "side", "back"] as const;
export type Facing = (typeof FACINGS)[number];
