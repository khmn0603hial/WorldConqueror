import type { ResourceState, ResourceProvince } from './resources';
export type UrbanTier = 'RURAL' | 'TOWN' | 'METROPOLIS';
export type SlotBuildingType =
  | 'CIVILIAN_COMPLEX'
  | 'MILITARY_ARSENAL'
  | 'SHIPYARD'
  | 'FARM'
  | 'HEAVY_SMELTER'
  | 'SYNTHETIC_PLANT'
  | 'POWER_STATION'
  | 'SUPPLY_DEPOT';
export type WorkType =
  'INFRASTRUCTURE' | 'FORTIFICATIONS' | 'FLAK_BATTERY' | 'AIRBASE' | 'RADAR_TOWER' | 'NAVAL_PORT';
export type BuildingType = SlotBuildingType | WorkType;
export interface BuildingDefinition {
  id: BuildingType;
  name: string;
  costIC: number;
  isSlotBuilding: boolean;
  maxLevel: number;
  effect: string;
  requires?: 'coastal' | 'deposits';
}
export interface Factory {
  id: string;
  type: SlotBuildingType;
  costIC: number;
  completedAt: number;
  origin?: 'scenario';
}
export interface ProvinceConstruction {
  id: string;
  infrastructure: number;
  factorySlots: Factory[];
  works: Record<Exclude<WorkType, 'INFRASTRUCTURE'>, number>;
  deposits: string[];
  unrestRisk: number;
}
export interface ProvinceProfile {
  landAreaEstimate?: number;
  stateId?: string;
  latitude?: number;
  center?: import('./world').Coordinate;
  victoryPoints?: number;
  surrenderPopulation?: number;
  portName?: string;
  mountain?: boolean;
  europeanMetropolis?: boolean;
  id: string;
  name: string;
  ownerId: string;
  urbanTier: UrbanTier;
  industryWeight?: number;
  homeland?: boolean;
  coreCountryIds?: readonly string[];
  initialInfrastructure?: number;
  isCoastal: boolean;
  neighborIds: string[];
}
export interface ConstructionNation {
  creditIC: number;
  steel: number;
  unemployment: number;
  buildingCounts: Record<SlotBuildingType, number>;
}
export interface ConstructionJob {
  operation?: 'build' | 'demolish' | 'rail';
  railPaths?: string[][];
  targetId?: string;
  factoryLimit?: number;
  id: string;
  nationId: string;
  provinceId: string;
  buildingType: BuildingType;
  investedIC: number;
  totalCostIC: number;
}
export interface ConstructionEvent {
  id: number;
  tick: number;
  type: 'COMPLETE' | 'DEMOLITION' | 'DAMAGE' | 'CANCEL';
  nationId: string;
  provinceId: string;
  buildingType?: BuildingType;
  count: number;
  text: string;
}
export interface ConstructionState {
  worldTension?: number;
  germanFocus?: import('./german-focus').GermanFocusState;
  europeSupplyVersion?: 1;
  portSetupVersion?: 1;
  supply?: import('./supply').SupplyState;
  army?: import('./army').Army;
  research?: Record<string, import('./research').NationalResearch>;
  economy?: Record<string, import('./economy').EconomyState>;
  politics?: Record<string, import('./politics').PoliticsState>;
  production?: import('./production').ProductionState;
  resources?: ResourceState;
  factoryEconomyVersion?: 1;
  industrialSetupVersion?: 1 | 2;
  version: 1;
  tick: number;
  nextId: number;
  provinces: Record<string, ProvinceConstruction>;
  nations: Record<string, ConstructionNation>;
  queue: ConstructionJob[];
  events: ConstructionEvent[];
}
export interface ConstructionContext {
  rivers?: import('./world').World['terrain']['rivers'];
  politicalStates?: readonly import('./world').State[];
  resourceGeography?: {
    population?: Readonly<Record<string, number>>;
    provinces: Readonly<Record<string, ResourceProvince>>;
    landBorders: Readonly<Record<string, string[]>>;
  };
  provinceAliases?: Readonly<Record<string, string>>;
  profiles: ReadonlyMap<string, ProvinceProfile>;
}
export interface ConstructionResult {
  pending?: boolean;
  state: ConstructionState;
  ok: boolean;
  reason?: string;
}
