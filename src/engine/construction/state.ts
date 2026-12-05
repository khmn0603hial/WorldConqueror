import type {
  ConstructionContext,
  ConstructionEvent,
  ConstructionNation,
  ConstructionState,
  ProvinceConstruction,
} from '../../types/construction.ts';
import { CONSTRUCTION_BALANCE as B, EMPTY_COUNTS } from '../../data/buildings.ts';

export const createConstructionState = (): ConstructionState => ({
  version: 1,
  tick: 0,
  nextId: 1,
  provinces: {},
  nations: {},
  queue: [],
  events: [],
});
export function provinceState(
  state: ConstructionState,
  context: ConstructionContext,
  id: string,
): ProvinceConstruction {
  const profile = context.profiles.get(id);
  if (!profile) throw new Error('알 수 없는 프로빈스입니다.');
  return (
    state.provinces[id] ?? {
      id,
      infrastructure: profile.urbanTier === 'METROPOLIS' ? 3 : profile.urbanTier === 'TOWN' ? 2 : 1,
      factorySlots: [],
      deposits: [],
      unrestRisk: 0,
      works: { FORTIFICATIONS: 0, FLAK_BATTERY: 0, AIRBASE: 0, RADAR_TOWER: 0, NAVAL_PORT: 0 },
    }
  );
}
const initialUnemployment: Record<string, number> = {
  USA: 69,
  GBR: 65,
  FRA: 63,
  GER: 68,
  JPN: 61,
  ITA: 60,
  SOV: 10,
};
export function nationState(state: ConstructionState, id: string): ConstructionNation {
  return (
    state.nations[id] ?? {
      creditIC: 0,
      steel: 0,
      unemployment: initialUnemployment[id] ?? B.startingUnemployment,
      buildingCounts: EMPTY_COUNTS(),
    }
  );
}
export function constructionIC(state: ConstructionState, id: string) {
  const count = nationState(state, id).buildingCounts.CIVILIAN_COMPLEX;
  return state.factoryEconomyVersion === 1
    ? count * B.factoryICPerTick
    : B.baseIC + count * B.civilianIC;
}
export function withEvent(
  state: ConstructionState,
  event: Omit<ConstructionEvent, 'id' | 'tick'>,
): ConstructionState {
  return {
    ...state,
    nextId: state.nextId + 1,
    events: [...state.events, { ...event, id: state.nextId, tick: state.tick }].slice(-60),
  };
}
