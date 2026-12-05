import { BUILDING_CATALOG } from '../data/buildings.ts';
import type { ConstructionContext, ConstructionState, Factory } from '../types/construction';
import { nationState, withEvent } from './construction/state.ts';

export const FACTORY_SALE_VALUE = 100;

export function factorySaleCandidates(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
) {
  const candidates: { provinceId: string; factories: Factory[] }[] = [];
  for (const province of Object.values(state.provinces)) {
    if (context.profiles.get(province.id)?.ownerId !== nationId) continue;
    const factories = province.factorySlots.filter(
      ({ type }) => type !== 'FARM' && type !== 'SUPPLY_DEPOT',
    );
    if (factories.length) candidates.push({ provinceId: province.id, factories });
  }
  return candidates;
}

export function sellFactory(
  state: ConstructionState,
  context: ConstructionContext,
  nationId: string,
  eventId: number,
) {
  const resources = state.resources;
  const treasury = resources?.nations[nationId];
  if (!resources || !treasury) return state;
  const candidates = factorySaleCandidates(state, context, nationId);
  if (!candidates.length) return state;
  const roll = Math.imul(state.tick + 1, 0x9e3779b1) ^ Math.imul(eventId, 0x85ebca6b);
  const { provinceId, factories } = candidates[(roll >>> 0) % candidates.length];
  const province = state.provinces[provinceId];
  const factory = factories[(Math.imul(roll ^ (roll >>> 16), 0xc2b2ae35) >>> 0) % factories.length];
  const nation = nationState(state, nationId);
  return withEvent(
    {
      ...state,
      provinces: {
        ...state.provinces,
        [provinceId]: { ...province, factorySlots: province.factorySlots.filter((f) => f !== factory) },
      },
      nations: {
        ...state.nations,
        [nationId]: {
          ...nation,
          buildingCounts: {
            ...nation.buildingCounts,
            [factory.type]: nation.buildingCounts[factory.type] - 1,
          },
        },
      },
      queue: state.queue.filter((job) => job.provinceId !== provinceId || job.targetId !== factory.id),
      resources: {
        ...resources,
        nations: {
          ...resources.nations,
          [nationId]: { ...treasury, treasury: treasury.treasury + FACTORY_SALE_VALUE },
        },
      },
    },
    {
      type: 'DEMOLITION',
      nationId,
      provinceId,
      buildingType: factory.type,
      count: 1,
      text: `${context.profiles.get(provinceId)?.name} · ${BUILDING_CATALOG[factory.type].name} 매각 (+¤${FACTORY_SALE_VALUE})`,
    },
  );
}
