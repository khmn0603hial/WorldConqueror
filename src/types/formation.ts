import type { CorpsType, Support } from './army';
export const landWeapons = ['INFANTRY_EQ', 'ARTILLERY', 'ARMOR'] as const;
export type LandWeapon = (typeof landWeapons)[number];
export interface Battalion {
  weapon: LandWeapon;
  level: number;
  motorized?: boolean;
}
export interface Formation {
  id: number;
  name: string;
  type: CorpsType;
  line: Battalion[];
  support: Support[];
}
export interface TrainingJob {
  id: number;
  nation: string;
  rally: string;
  formation: Formation;
  progress: number;
  equipped: boolean;
}
