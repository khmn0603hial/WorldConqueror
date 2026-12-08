import { formationStats } from './formation-stats.ts';
import type { World } from '../types/world';
import type { ConstructionState, ConstructionContext } from '../types/construction';
import { emptyArmy, recruit } from './army.ts';
import type { Battalion } from '../types/formation';
export function addSubject(world: World) {
  const states = world.states.filter((s) => s.ownerId === 'JPN' && s.name === '조선');
  if (!states.length) return world;
  const ids = new Set(states.map((s) => s.id)),
    j = world.countries.find((c) => c.id === 'JPN')!;
  const cities = world.cities.filter((c) => ids.has(c.stateId)),
    capital =
      cities.find((c) => ['경성', '서울'].includes(c.name) || c.searchAlias === '서울') ?? cities[0];
  const seat = states.find((s) => s.id === capital?.stateId) ?? states[0];
  for (const s of states)
    Object.assign(s, {
      ownerId: 'KGG',
      controllerId: 'KGG',
      coreCountryIds: ['KGG'],
      isCapital: s === seat,
    });
  for (const p of world.provinces)
    if (ids.has(p.stateId))
      Object.assign(p, { ownerId: 'KGG', controllerId: 'KGG', isCapital: p.id === capital?.provinceId });
  for (const c of cities) Object.assign(c, { ownerId: 'KGG', capital: c === capital });
  j.ownedStateIds = j.ownedStateIds.filter((id) => !ids.has(id));
  j.coreStateIds = j.coreStateIds.filter((id) => !ids.has(id));
  world.countries.push({
    id: 'KGG',
    name: '조선총독부',
    fullName: '조선총독부',
    color: '#8c855b',
    region: j.region,
    playable: true,
    category: 'general',
    capital: capital?.coordinate ?? seat.center,
    capitalName: capital?.name ?? seat.name,
    ownedStateIds: [...ids],
    coreStateIds: [...ids],
    geometry: seat.geometry,
  });
  return world;
}
const counts: Record<string, [number, number]> = {
  USA: [20, 9],
  GBR: [25, 6],
  FRA: [15, 6],
  GER: [11, 6],
  CHN: [10, 2],
  JPN: [15, 6],
  KIA: [3, 2],
};
export function seedArmies(s: ConstructionState, c: ConstructionContext) {
  let next = { ...s, army: emptyArmy() } as ConstructionState;
  const profiles = [...c.profiles.values()],
    front = c.profiles.get('KIA-front-1')?.neighborIds ?? [];
  for (const n of Object.keys(s.resources?.nations ?? {}).sort(
    (a, b) => Number(b === 'KIA') - Number(a === 'KIA'),
  )) {
    const own = profiles.filter((p) => p.ownerId === n),
      core = own.filter((p) => p.homeland);
    const sites = (core.length ? core : own).sort(
      (a, b) => (b.victoryPoints ?? 0) - (a.victoryPoints ?? 0),
    );
    if (!sites.length) continue;
    const east = front.filter((id) => ['JPN', 'KGG'].includes(c.profiles.get(id)?.ownerId ?? ''));
    const [count, inf] = counts[n] ?? [1, 2];
    for (let i = 0; i < count; i++) {
      const kw = n === 'JPN' && i < east.length,
        loc = sites[i % Math.min(sites.length, Math.max(count, 1))].id;
      next = recruit(next, c, n, loc, 'infantry', []);
      const u = next.army!.corps.at(-1)!;
      if (kw) u.location = east[i];
      const line: Battalion[] = Array.from({ length: kw ? 9 : inf }, () => ({
        weapon: 'INFANTRY_EQ',
        level: 1,
      }));
      if (kw) line.push({ weapon: 'ARTILLERY', level: 1 });
      const name = kw ? '관동군' : inf + '보 보병사단';
      u.manpowerReserved = true;
      u.formation = { id: 0, name, type: 'infantry', line, support: [] };
      u.modelKey = name;
    }
  }
  if (next.resources) {
    const nations = { ...next.resources.nations };
    for (const u of next.army!.corps) {
      const nation = nations[u.nation];
      nations[u.nation] = {
        ...nation,
        militaryManpower: (nation.militaryManpower ?? 0) + formationStats(u.formation!).men,
      };
    }
    next = { ...next, resources: { ...next.resources, nations } };
  }
  return next;
}
export function joinWars(s: ConstructionState) {
  const r = s.resources,
    parent = r?.nations.JPN,
    child = r?.nations.KGG;
  if (!r || !parent || !child || s.army?.defeated?.some((id) => id === 'JPN' || id === 'KGG')) return s;
  if (
    parent.transitAllies.includes('KGG') &&
    child.transitAllies.includes('JPN') &&
    parent.atWarWith.length === child.atWarWith.length &&
    parent.atWarWith.every((id) => child.atWarWith.includes(id))
  )
    return s;
  const enemies = [...new Set([...parent.atWarWith, ...child.atWarWith])].filter(
    (n) => !['JPN', 'KGG'].includes(n),
  );
  const nations: typeof r.nations = {
    ...r.nations,
    JPN: {
      ...parent,
      atWarWith: enemies,
      transitAllies: [...new Set([...parent.transitAllies, 'KGG'])],
    },
    KGG: { ...child, atWarWith: enemies, transitAllies: [...new Set([...child.transitAllies, 'JPN'])] },
  };
  for (const id of enemies)
    if (nations[id])
      nations[id] = {
        ...nations[id],
        atWarWith: [...new Set([...nations[id].atWarWith, 'JPN', 'KGG'])],
      };
  return { ...s, resources: { ...r, nations } };
}
