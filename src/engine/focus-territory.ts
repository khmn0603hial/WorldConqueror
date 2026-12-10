import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { World } from '../types/world';
import { newResourceNation } from './resource-setup.ts';
import { removeAnnexedForces } from './annexed-forces.ts';

const regions = [
  ['saar', 'SAR', ''],
  ['anschluss', 'AUS', ''],
  ['munich', 'CZE', '주데텐'],
  ['czech', 'CZE', ''],
  ['memel', 'LIT', '메멜'],
  ['danzig', 'DZG', ''],
];

export function restoreFocusCores(s: ConstructionState, c: ConstructionContext) {
  const army = s.army;
  if (!army?.annexed || army.focusCores) return s;
  const focusCores: Record<string, string> = {};
  for (const [focus, nation, name] of regions) {
    if (!s.germanFocus?.completed.includes(focus)) continue;
    for (const region of c.politicalStates ?? []) {
      if (region.ownerId !== nation || !(region.historicalRegion ?? region.name).includes(name))
        continue;
      for (const id of region.provinceIds) if (army.annexed[id] === 'GER') focusCores[id] = 'GER';
    }
  }
  return Object.keys(focusCores).length ? { ...s, army: { ...army, focusCores } } : s;
}

export function addSlovakIdentity(world: World) {
  const czech = world.countries.find((country) => country.id === 'CZE');
  const seat = world.states.find(
    (region) => region.ownerId === 'CZE' && region.historicalRegion === '슬로바키아',
  );
  if (!czech || !seat || world.countries.some((country) => country.id === 'SLO')) return world;
  const capital = world.cities.find((city) => city.stateId === seat.id && city.name === '브라티슬라바');
  world.countries.push({
    ...czech,
    id: 'SLO',
    name: '슬로바키아',
    fullName: '슬로바키아',
    color: '#858fbb',
    playable: false,
    capital: capital?.coordinate ?? seat.center,
    capitalName: capital?.name ?? seat.name,
    ownedStateIds: [],
    coreStateIds: [seat.id],
    geometry: undefined,
  });
  return world;
}

export function establishSlovakia(s: ConstructionState, c: ConstructionContext) {
  if (!s.army || !s.resources) return s;
  const region = c.politicalStates?.find(
    (item) => item.ownerId === 'CZE' && item.historicalRegion === '슬로바키아',
  );
  if (!region) return s;
  const ids = region.provinceIds.filter(
    (id) => (s.army!.control[id] ?? s.army!.annexed?.[id] ?? 'CZE') === 'CZE',
  );
  if (!ids.length) return s;
  const ceded = Object.fromEntries(ids.map((id) => [id, 'SLO']));
  const capital = ids.reduce((best, id) =>
    (c.profiles.get(id)?.victoryPoints ?? 0) > (c.profiles.get(best)?.victoryPoints ?? 0) ? id : best,
  );
  return {
    ...s,
    army: removeAnnexedForces(
      {
        ...s.army,
        control: { ...s.army.control, ...ceded },
        annexed: { ...s.army.annexed, ...ceded },
        focusCores: { ...s.army.focusCores, ...ceded },
        subjects: { ...s.army.subjects, SLO: 'GER' },
        capitals: { ...s.army.capitals, SLO: capital },
      },
      c,
      ['CZE'],
    ),
    resources: {
      ...s.resources,
      nations: {
        ...s.resources.nations,
        SLO: { ...newResourceNation(), transitAllies: ['GER'] },
      },
    },
  };
}
