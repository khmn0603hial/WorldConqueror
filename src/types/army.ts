export const corpsTypes = ['infantry', 'armor', 'mountain', 'motor', 'mechanized', 'mixed'] as const;
export const supports = ['artillery', 'engineer', 'flak', 'scout', 'logistics'] as const;
export type CorpsType = (typeof corpsTypes)[number];
export type Support = (typeof supports)[number];
export interface Commander {
  name?: string;
  level?: number;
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
  planOrder?: true;
  formation?: import('./formation').Formation;
  equipment?: Partial<Record<`${import('./production').EquipmentType}:${number}`, number>>;
  manpowerReserved?: boolean;
  modelKey?: string;
  march?: { path: string[]; elapsed: number; stops?: string[]; friendlyOnly?: boolean };
  retreat?: { from: string; tick: number };
}
export interface Army {
  europe?: {
    neutral: string[];
    historicalStart?: true;
    germanInvasion?: number;
    separatePolishWar?: true;
    partitioned?: true;
    sovietCreditVoided?: true;
    sovietPolishLosses?: number;
    sovietPolishSites?: number;
    exiles?: Partial<Record<'POL' | 'FRA', string>>;
    frenchSettlement?: 'pending' | 'vichy' | 'annex';
  };
  capitals?: Record<string, string>;
  subjects?: Record<string, string>;
  occupation?: Record<string, { resistance: number; supplied: number }>;
  colonialLaws?: Record<string, 'lenient' | 'balanced' | 'strict'>;
  factions?: Record<string, string[]>;
  guarantees?: Record<string, string[]>;
  scenarioDiplomacy?: 1 | 2;
  capitulated?: string[];
  casualties?: Record<string, number>;
  mechanizedPreset?: true;
  formations?: Record<string, import('./formation').Formation[]>;
  training?: import('./formation').TrainingJob[];
  corpsCardOrder?: Record<string, number[]>;
  groups?: {
    id: number;
    nation: string;
    leader?: number;
    name?: string;
    plan?: FrontPlan;
    fallback?: string[];
    deploymentControl?: 'ai' | 'player';
  }[];
  generals?: { id: number; nation: string; stats: Commander }[];
  corps: Corps[];
  peace?: {
    winner: string;
    loser: string;
    subjects?: string[];
    conference?: Conference;
    puppetSeat?: string;
    puppet?: string;
  }[];
  subjectCalls?: string[];
  defeated?: string[];
  annexed?: Record<string, string>;
  focusCores?: Record<string, string>;
  puppetCountries?: Record<string, { origin: string; sponsor: string; seat: string }>;
  control: Record<string, string>;
  mobilized: string[];
  next: number;
}
export interface Conference {
  order: string[];
  turn: number;
  points: Record<string, number>;
  claims: Record<string, string>;
  puppetClaims?: Record<string, true>;
  claimCosts?: Record<string, number>;
  satisfied: string[];
  dispute?: {
    region: string;
    bidders: [string, string];
    next: string;
    high: string;
    bid: number;
    puppetBidders?: Record<string, true>;
  };
}
export interface OperationBranch {
  route: string[];
  kind?: 'advance' | 'offensive';
  objectives?: string[];
}
export type OperationStance = 'aggressive' | 'active' | 'cautious';
export interface FrontPlan extends OperationBranch {
  defense?: 'hold' | 'depth';
  depthLine?: string[];
  preparing?: true;
  stance?: OperationStance;
  branches?: OperationBranch[];
  opponent: string;
  front: string[];
  running: boolean;
}
