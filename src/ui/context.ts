import type { ResourceType } from '../types/resources';
import type { GameState, Lens, World } from '../types';
import type { WorldIndex } from '../engine/world-index';
import type { ConstructionStore } from '../store/construction-store';

export interface UiState {
  game: GameState;
  saved: GameState | null;
  candidate: string;
  stateId: string | null;
  provinceId: string | null;
  lens: Lens;
  constructionMap: boolean;
  resourceMap: boolean;
  civicMap?: boolean;
  originPanel?: boolean;
  readEvent?: number;
  personPlacement?: number;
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
    | 'characters';
}
export interface UiContext {
  world: World;
  index: WorldIndex;
  ui: UiState;
  construction: ConstructionStore;
}
export const playing = (ctx: UiContext) => ctx.ui.game.phase === 'atlas';
