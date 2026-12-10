import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Corps } from '../types/army';
import type { Formation } from '../types/formation';
import { formationStats } from './formation-stats.ts';
import { equipmentNeeds } from './recruitment.ts';

function seedDivisions(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  template: Corps,
  preset: Formation,
  count: number,
) {
  const army = s.army;
  const country = s.resources?.nations[nation];
  if (count <= 0 || !army || !s.resources || !country || army.defeated?.includes(nation)) return s;
  const sites = [...c.profiles.values()]
    .filter(
      (province) =>
        (army.control[province.id] ?? army.annexed?.[province.id] ?? province.ownerId) === nation &&
        (army.focusCores?.[province.id] === nation || province.coreCountryIds?.includes(nation)),
    )
    .sort((a, b) => (b.victoryPoints ?? 0) - (a.victoryPoints ?? 0));
  if (!sites.length) return s;
  const staging = sites.slice(0, Math.ceil(count / 4));
  const id = army.next;
  const formation = preset.id ? preset : { ...preset, id };
  const forms = preset.id
    ? army.formations
    : {
        ...army.formations,
        [nation]: [...(army.formations?.[nation] ?? []), formation],
      };
  const first = id + Number(!preset.id);
  const equipment = Object.fromEntries(equipmentNeeds(formation));
  const added = Array.from({ length: count }, (_, i) => ({
    ...template,
    commander: structuredClone(template.commander),
    id: first + i,
    formation,
    type: formation.type,
    support: [...formation.support],
    modelKey: JSON.stringify([formation.type, formation.line, formation.support]),
    location: staging[i % staging.length].id,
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
    army: { ...army, formations: forms, corps: [...army.corps, ...added], next: first + added.length },
    resources: {
      ...s.resources,
      nations: {
        ...s.resources.nations,
        [nation]: {
          ...country,
          militaryManpower:
            (country.militaryManpower ?? 0) + added.length * formationStats(formation).men,
        },
      },
    },
  };
}

export function seedScenarioArmies(s: ConstructionState, c: ConstructionContext, year: number) {
  if ((year !== 1936 && year !== 1939) || !s.army) return s;
  const polish = s.army.corps.filter((unit) => unit.nation === 'POL');
  const preset = polish.find((unit) => unit.formation?.line.length);
  if (preset?.formation)
    s = seedDivisions(s, c, 'POL', preset, preset.formation, (year === 1939 ? 45 : 20) - polish.length);
  if (year !== 1939 || !s.army) return s;
  const italy = s.army.corps.filter((unit) => unit.nation === 'ITA');
  const italian = italy.find((unit) => unit.formation?.line.length);
  let next = italian?.formation
    ? seedDivisions(s, c, 'ITA', italian, italian.formation, 30 - italy.length)
    : s;
  const germany = s.army.corps.filter((unit) => unit.nation === 'GER');
  const regular = germany.find((unit) => unit.type === 'infantry' && unit.formation?.line.length);
  if (!regular?.formation || germany.length >= 160) return next;
  const count = germany.filter((unit) => unit.formation?.name === '3호전차사단').length;
  const armor = next.army?.formations?.GER?.find((formation) => formation.name === '3호전차사단');
  const infantryLevel = regular.formation.line.find((b) => b.weapon === 'INFANTRY_EQ')?.level ?? 1;
  const tank = { weapon: 'ARMOR', level: 4 } as const; // 3호 전차 E형
  const motor = { weapon: 'INFANTRY_EQ', level: infantryLevel, motorized: true } as const;
  next = seedDivisions(
    next,
    c,
    'GER',
    regular,
    armor ?? {
      id: 0,
      name: '3호전차사단',
      type: 'mechanized',
      line: [tank, tank, motor, motor],
      support: [],
    },
    Math.min(160 - germany.length, 10 - count),
  );
  const remaining =
    160 - (next.army?.corps.filter((unit) => unit.nation === 'GER').length ?? germany.length);
  return seedDivisions(next, c, 'GER', regular, regular.formation, remaining);
}
