import type { ConstructionContext, ConstructionState } from '../../types/construction.ts';
import { provinceState } from './state.ts';

const levels = { FRA: 10, GER: 5 };

export function seedBorderForts(state: ConstructionState, context: ConstructionContext) {
  let provinces = state.provinces;
  for (const profile of context.profiles.values()) {
    const owner = profile.ownerId;
    if (owner !== 'FRA' && owner !== 'GER') continue;
    const neighbor = owner === 'FRA' ? 'GER' : 'FRA';
    if (
      !profile.homeland ||
      !profile.neighborIds.some((id) => context.profiles.get(id)?.ownerId === neighbor)
    )
      continue;
    const level = levels[owner];
    const existing = provinceState(state, context, profile.id);
    if (existing.works.FORTIFICATIONS >= level) continue;
    if (provinces === state.provinces) provinces = { ...provinces };
    provinces[profile.id] = { ...existing, works: { ...existing.works, FORTIFICATIONS: level } };
  }
  return provinces === state.provinces ? state : { ...state, provinces };
}
