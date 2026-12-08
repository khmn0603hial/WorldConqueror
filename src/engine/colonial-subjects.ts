import type { World, Geometry } from '../types/world';
const administrations = [
  { parent: 'USA', id: 'PHI', name: '필리핀 자치령', roots: ['USA-state-0622'], color: '#9c805e' },
  {
    parent: 'FRA',
    id: 'VIN',
    name: '프랑스령 인도차이나',
    roots: ['FRA-state-0527', 'FRA-state-0548', 'FRA-state-0549'],
    color: '#718f88',
  },
  {
    parent: 'ITA',
    id: 'ISM',
    name: '이탈리아령 소말릴란드',
    roots: ['ITA-state-0546'],
    color: '#b79a63',
  },
];
export const colonialSubjectIds = new Set(administrations.map((a) => a.id));
export function addColonialSubjects(world: World) {
  for (const a of administrations) {
    const states = world.states.filter(
      (s) => s.ownerId === a.parent && a.roots.some((k) => s.id === k || s.id.startsWith(k + '-X')),
    );
    const parent = world.countries.find((c) => c.id === a.parent),
      seat = states[0];
    if (!parent || !seat) continue;
    const ids = new Set(states.map((s) => s.id)),
      cities = world.cities.filter((c) => ids.has(c.stateId));
    const capital = cities.find((c) => c.role !== 'minor') ?? cities[0];
    const provinces = world.provinces.filter((p) => ids.has(p.stateId));
    const capitalId = capital?.provinceId ?? seat.provinceIds[0];
    const geometry: Geometry = {
      type: 'MultiPolygon',
      coordinates: states.flatMap((s) =>
        s.geometry.type === 'Polygon' ? [s.geometry.coordinates] : s.geometry.coordinates,
      ),
    };
    for (const s of states)
      Object.assign(s, {
        ownerId: a.id,
        controllerId: a.id,
        coreCountryIds: [a.id],
        isCapital: s.id === (capital?.stateId ?? seat.id),
      });
    for (const p of provinces)
      Object.assign(p, { ownerId: a.id, controllerId: a.id, isCapital: p.id === capitalId });
    for (const city of cities) Object.assign(city, { ownerId: a.id, capital: city === capital });
    parent.ownedStateIds = parent.ownedStateIds.filter((id) => !ids.has(id));
    parent.coreStateIds = parent.coreStateIds.filter((id) => !ids.has(id));
    world.countries.push({
      id: a.id,
      name: a.name,
      fullName: a.name,
      region: parent.region,
      color: a.color,
      playable: true,
      category: 'general',
      ownedStateIds: [...ids],
      coreStateIds: [...ids],
      capital: capital?.coordinate ?? seat.center,
      capitalName: capital?.name ?? seat.name,
      geometry,
    });
  }
  return world;
}
