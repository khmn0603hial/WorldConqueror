export const WEEKLY_EVENT_KINDS = [
  'hunger_march',
  'financial_crash',
  'depression_recovery',
  'industrial_accident',
  'resource_black_market',
  'convoy_shortage',
  'coalition_crisis',
  'general_strike',
  'street_clashes',
  'constitutional_crisis',
  'military_coup',
  'war_bonds',
] as const;
export type WeeklyEventKind = (typeof WEEKLY_EVENT_KINDS)[number];
export const isWeeklyEvent = (kind: string): kind is WeeklyEventKind =>
  WEEKLY_EVENT_KINDS.some((value) => value === kind);

export interface WeeklyMemory {
  cooldowns?: Partial<Record<WeeklyEventKind, number>>;
  deficitSince?: number;
  warSince?: number;
  decrees?: number;
  decreeLockUntil?: number;
  coalitionConflict?: number[];
  crashReviewAt?: number;
}

export interface WeeklyModifier {
  kind: WeeklyEventKind;
  until: number;
  construction?: number;
  goods?: number;
  production?: number;
  shortage?: number;
}
