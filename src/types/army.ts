export const corpsTypes = ['infantry', 'armor', 'mountain', 'motor', 'mechanized'] as const;
export const supports = ['artillery', 'engineer', 'flak', 'scout', 'logistics'] as const;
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
  personnel?: number;
  supplyReserve?: number;
  commander: Commander;
  group?: number;
  target?: string;
  formation?: import('./formation').Formation;
  equipment?: Partial<Record<`${import('./production').EquipmentType}:${number}`, number>>;
  manpowerReserved?: boolean;
  modelKey?: string;
  march?: { path: string[]; elapsed: number };
  retreat?: { from: string; tick: number };
}
export interface Army {
  mechanizedPreset?: true;
  formations?: Record<string, import('./formation').Formation[]>;
  training?: import('./formation').TrainingJob[];
  groups?: { id: number; nation: string; leader?: number }[];
  generals?: { id: number; nation: string; stats: Commander }[];
  corps: Corps[];
  peace?: { winner: string; loser: string; subjects?: string[] }[];
  subjectCalls?: string[];
  defeated?: string[];
  annexed?: Record<string, string>;
  control: Record<string, string>;
  mobilized: string[];
  next: number;
}
