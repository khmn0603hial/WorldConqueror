import { BUILDING_CATALOG } from '../data/buildings.ts';
import type { ConstructionContext, ConstructionState, SlotBuildingType } from '../types/construction';
import { canConstruct } from './construction/rules.ts';
import { nationState, provinceState } from './construction/state.ts';

export function seedScenarioItalianIndustry(s: ConstructionState, c: ConstructionContext, year: number) {
  if (year !== 1939 || !s.resources?.nations.ITA || s.army?.defeated?.includes('ITA')) return s;
  const owned = [...c.profiles.values()].filter((p) => (s.army?.annexed?.[p.id] ?? p.ownerId) === 'ITA');
  const sites = owned
    .filter((p) => p.homeland && (s.army?.control[p.id] ?? 'ITA') === 'ITA')
    .sort((a, b) => (b.industryWeight ?? 0) - (a.industryWeight ?? 0));
  const nation = nationState(s, 'ITA');
  const counted = { ...nation.buildingCounts };
  const provinces = { ...s.provinces };
  let nextId = s.nextId;
  const next = { ...s, provinces };
  const targets: [SlotBuildingType, number][] = [
    ['CIVILIAN_COMPLEX', 15],
    ['MILITARY_ARSENAL', 22],
  ];
  for (const [type, total] of targets) {
    counted[type] = owned.reduce(
      (sum, p) =>
        sum + (provinces[p.id]?.factorySlots.filter((factory) => factory.type === type).length ?? 0),
      0,
    );
    while (counted[type] < total) {
      const site = sites.find((p) => canConstruct(next, c, 'ITA', p.id, type).ok);
      if (!site) break;
      const province = provinceState(next, c, site.id);
      provinces[site.id] = {
        ...province,
        factorySlots: [
          ...province.factorySlots,
          {
            id: `factory-job-${nextId++}`,
            type,
            completedAt: s.tick,
            costIC: BUILDING_CATALOG[type].costIC,
            origin: 'scenario',
          },
        ],
      };
      counted[type]++;
    }
  }
  return { ...next, nextId, nations: { ...s.nations, ITA: { ...nation, buildingCounts: counted } } };
}
