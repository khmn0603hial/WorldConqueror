export type EconomyLaw = 'DEPRESSION' | 'CIVILIAN' | 'PARTIAL_MOB' | 'WAR_ECONOMY' | 'TOTAL_MOB';
export type FiscalPolicy = 'PUBLIC_WORKS' | 'DEFICIT_BONDS' | 'AUSTERITY';
export interface EconomyState {
  law: EconomyLaw;
  policies: FiscalPolicy[];
  inflation: number;
  crashTicks: number;
}
