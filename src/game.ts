import type { GameState, World } from './types.ts';

export const createGame = (): GameState => ({
  schemaVersion: 1, date: '1930-01-01', phase: 'selection', playerCountryId: null,
  relations: {}, systems: { clock: false, combat: false, economy: false, surrender: false },
});

/** The only domain transition in v0.1; no tick loop or placeholder combat. */
export function chooseCountry(state: GameState, world: World, countryId: string): GameState {
  const country = world.countries.find(c => c.id === countryId);
  if (!country?.playable || !country.ownedStateIds.length) throw new Error('플레이 가능한 국가가 아닙니다.');
  return { ...state, phase: 'atlas', playerCountryId: countryId,
    relations: Object.fromEntries(world.countries.filter(c => c.playable).map(c => [c.id, c.id === countryId ? 'PLAYER' : 'ENEMY'])) };
}

export function restoreGame(raw: string, world: World): GameState {
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !('schemaVersion' in data) || data.schemaVersion !== 1 || !('playerCountryId' in data) || typeof data.playerCountryId !== 'string') {
    throw new Error('저장 데이터 형식이 올바르지 않습니다.');
  }
  // Never trust persisted relations, date or feature switches.
  return chooseCountry(createGame(), world, data.playerCountryId);
}

export function countryStats(world: World, countryId: string) {
  const owned = world.states.filter(s => s.ownerId === countryId);
  const cores = world.states.filter(s => s.coreCountryIds.includes(countryId));
  const cities = world.cities.filter(c => owned.some(s => s.id === c.stateId));
  return { states: owned.length, provinces: owned.reduce((n,s) => n+s.provinceIds.length,0), cores: cores.length, cities,
    coreCities: world.cities.filter(c => cores.some(s => s.id === c.stateId)) };
}
