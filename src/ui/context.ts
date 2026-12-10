import type { ChartRange } from './economy-charts';
import type { ScienceBranch, WeaponCategory } from '../types/research';
import type { ResourceType } from '../types/resources';
import type { GameState, Lens, World } from '../types';
import type { WorldIndex } from '../engine/world-index';
import type { ConstructionStore } from '../store/construction-store';
import type { ScenarioYear } from '../store/scenario-simulation';

export interface UiState {
  productionCatalog?: 'current' | 'legacy';
  scenarioYear?: ScenarioYear;
  scenarioProgress?: number;
  diplomacyCountry?: string;
  seaSupplyHits?: {
    key: string;
    from: string;
    to: string;
    x: number;
    y: number;
    endX: number;
    endY: number;
  }[];
  supplyMap?: boolean;
  railStops?: string[];
  railShift?: boolean;
  railPick?: (id: string, shift: boolean) => boolean;
  armyMissionPick?: (id: string) => boolean;
  peacePick?: (id: string) => boolean;
  peacePreview?: {
    winner: string;
    loser: string;
    subjects?: string[];
    claims?: Record<string, string>;
    puppetClaims?: Record<string, true>;
    demands: string[];
  };
  armyPlacement?: boolean;
  game: GameState;
  saved: GameState | null;
  candidate: string;
  stateId: string | null;
  provinceId: string | null;
  lens: Lens;
  constructionMap: boolean;
  resourceMap: boolean;
  civicMap?: boolean;
  economyChartRange?: ChartRange;
  originPanel?: boolean;
  readEvents?: number[];
  autoNewsSeen?: { session: number; id: number; nation: string };
  researchMap?: boolean;
  researchView?: 'equipment' | 'science';
  researchScienceBranch?: ScienceBranch;
  researchWeaponCategory?: WeaponCategory | 'MOTOR_INFANTRY' | 'MOTOR_ARTILLERY';
  researchSlot?: number;
  researchSeen?: string;
  personPlacement?: number;
  characterView?: 'roster' | 'appointment';
  personEffects?: number;
  resourceType: ResourceType;
  cities: boolean;
  labels: boolean;
  terrain: boolean;
  search: string;
  region: string;
  tab:
    | 'states'
    | 'cities'
    | 'construction'
    | 'resources'
    | 'economy'
    | 'nation'
    | 'production'
    | 'warehouse'
    | 'politics'
    | 'events'
    | 'characters'
    | 'army'
    | 'focus'
    | 'occupation'
    | 'factions'
    | 'diplomacy'
    | 'research';
}
export interface UiContext {
  world: World;
  index: WorldIndex;
  ui: UiState;
  construction: ConstructionStore;
}
export const playing = (ctx: UiContext) => ctx.ui.game.phase === 'atlas';

const officeTabs = [
  'economy',
  'nation',
  'production',
  'warehouse',
  'politics',
  'events',
  'characters',
  'army',
  'research',
  'diplomacy',
  'factions',
  'focus',
  'occupation',
] as const;
export const isOfficeTab = (tab: UiState['tab']) => officeTabs.some((office) => office === tab);
export const isFeatureTab = (tab: UiState['tab']) =>
  isOfficeTab(tab) || tab === 'construction' || tab === 'resources';
