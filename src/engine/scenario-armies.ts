import type { ConstructionContext, ConstructionState } from '../types/construction';
import { formationStats } from './formation-stats.ts';
import { equipmentNeeds } from './recruitment.ts';

export function seedScenarioItaly(s: ConstructionState, c: ConstructionContext, year: number) {
  const army = s.army;
  const italy = s.resources?.nations.ITA;
  if (year !== 1939 || !army || !s.resources || !italy || army.defeated?.includes('ITA')) return s;
  const roster = army.corps.filter((unit) => unit.nation === 'ITA');
  const template = roster.find((unit) => unit.formation?.line.length);
  if (roster.length >= 30 || !template?.formation) return s;
  const sites = [...c.profiles.values()]
    .filter(
      (province) =>
        (army.control[province.id] ?? province.ownerId) === 'ITA' &&
        province.coreCountryIds?.includes('ITA'),
    )
    .sort((a, b) => (b.victoryPoints ?? 0) - (a.victoryPoints ?? 0));
  if (!sites.length) return s;
  const formation = template.formation;
  const equipment = Object.fromEntries(equipmentNeeds(formation));
  const added = Array.from({ length: 30 - roster.length }, (_, i) => ({
    ...template,
    commander: structuredClone(template.commander),
    id: army.next + i,
    formation,
    location: sites[i % sites.length].id,
    org: 100,
    strength: 100,
    personnel: 100,
    supplyReserve: 100,
    equipment: { ...equipment },
    manpowerReserved: true,
    group: undefined,
    target: undefined,
    march: undefined,
    retreat: undefined,
    planOrder: undefined,
  }));
  return {
    ...s,
    army: { ...army, corps: [...army.corps, ...added], next: army.next + added.length },
    resources: {
      ...s.resources,
      nations: {
        ...s.resources.nations,
        ITA: {
          ...italy,
          militaryManpower: (italy.militaryManpower ?? 0) + added.length * formationStats(formation).men,
        },
      },
    },
  };
}
