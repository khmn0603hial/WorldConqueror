export const corpsTypes = ['infantry', 'armor', 'mountain', 'motor'] as const;
export const supports = ['artillery', 'engineer', 'flak', 'scout'] as const;
export type CorpsType = (typeof corpsTypes)[number];
export type Support = (typeof supports)[number];
export interface Commander {
  attack: number;
  defense: number;
  maneuver: number;
  logistics: number;
  loyalty: number;
  faction: string;
  traits: string[];
  victories: number;
}
export interface Corps {
  id: number;
  nation: string;
  location: string;
  type: CorpsType;
  support: Support[];
  org: number;
  strength: number;
  commander: Commander;
  group?: number;
  target?: string;
}
export interface Army {
  groups?: { id: number; nation: string; leader?: number }[];
  generals?: { id: number; nation: string; stats: Commander }[];
  corps: Corps[];
  control: Record<string, string>;
  mobilized: string[];
  next: number;
}
