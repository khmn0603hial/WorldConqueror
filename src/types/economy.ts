export type EconomyLaw = 'DEPRESSION' | 'CIVILIAN' | 'PARTIAL_MOB' | 'WAR_ECONOMY' | 'TOTAL_MOB';
export type TaxLevel = 'LOW' | 'STANDARD' | 'HIGH';
export type FiscalPolicy = 'PUBLIC_WORKS' | 'DEFICIT_BONDS' | 'AUSTERITY';
export const CRISIS_KINDS = ['arrears', 'food_crisis', 'strike'] as const;
export type CrisisKind = (typeof CRISIS_KINDS)[number];
export type CrisisIncident = { since: number; announced?: true; stateId?: string };
export type InflationPoint = { day: number; rate: number };
export type EconomyPoint = {
  day: number;
  unemployment: number;
  treasury: number;
  civilian: number;
  military: number;
};
export interface EconomyState {
  history?: EconomyPoint[];
  law: EconomyLaw;
  taxLevel?: TaxLevel;
  policies: FiscalPolicy[];
  inflation: number;
  crashTicks: number;
  financialCrisis?: true;
  weeklyModifiers?: import('./weekly-events').WeeklyModifier[];
  inflationHistory?: InflationPoint[];
  crises?: Partial<Record<CrisisKind, CrisisIncident>>;
  rationingUntil?: number;
  workStoppage?: { stateId: string; until: number };
}
