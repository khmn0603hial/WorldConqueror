import type { ConstructionState } from './construction';
export type ResourceType = 'STEEL' | 'OIL' | 'RARE_METALS' | 'RATIONS';
export type TradeLaw = 'FREE_TRADE' | 'LIMITED_EXPORTS' | 'CLOSED_ECONOMY';
export type ResourceAmounts = Record<ResourceType, number>;
export interface TradeDeal {
  id: string;
  importerId: string;
  exporterId: string;
  resourceType: ResourceType;
  units: number;
  paidCivilianIC: number;
  paidCurrencyPerDay: number;
  routeType: 'LAND' | 'SEA';
  efficiency: number;
}
export interface ResourceNation {
  law: TradeLaw;
  treasury: number;
  importPayments?: number;
  feeTotals?: Partial<
    Record<
      | 'construction'
      | 'constructionUpkeep'
      | 'trade'
      | 'line'
      | 'assignment'
      | 'maintenance'
      | 'lobby'
      | 'legislation'
      | 'politicalAction'
      | 'fiscalPolicy'
      | 'crisisRelief',
      number
    >
  >;
  stockpile: Pick<ResourceAmounts, 'OIL' | 'RATIONS'> & Partial<ResourceAmounts>;
  militaryManpower?: number;
  consumption: ResourceAmounts;
  convoys: number;
  seaEfficiency: number;
  transitAllies: string[];
  atWarWith: string[];
}
export interface ResourceProvince {
  id: string;
  controllerId: string;
  coastal: boolean;
  stateId?: string;
  cores?: readonly string[];
  location?: [number, number];
  rice?: boolean;
  farmland?: boolean;
  neighborIds: string[];
  base: ResourceAmounts;
}
export interface ResourceState {
  farmsInitialized?: boolean;
  version: 1;
  nextId: number;
  nations: Record<string, ResourceNation>;
  deals: TradeDeal[];
}
export interface ResourceGameState {
  population?: Readonly<Record<string, number>>;
  production?: Record<string, { base: ResourceAmounts; bonus: ResourceAmounts }>;
  ports?: ReadonlySet<string>;
  factoryPools?: Map<string, number[]>;
  resources: ResourceState;
  construction: ConstructionState;
  provinces: Readonly<Record<string, ResourceProvince>>;
  landBorders: Readonly<Record<string, string[]>>;
}
export interface ResourceLedgerRow {
  base: number;
  bonus: number;
  exports: number;
  imports: number;
  consumption: number;
  militaryRations?: number;
  net: number;
  shortage: boolean;
}
export interface TradeResult {
  state: ResourceState;
  ok: boolean;
  reason?: string;
}
