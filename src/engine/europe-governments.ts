import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { ProvinceProfile } from '../types/construction';
import { muster, controller } from './army.ts';
import { registerStartingFormations } from './recruitment.ts';
import { announce } from './coalitions.ts';
import { initialPolitics } from './politics.ts';
import { newResourceNation } from './resource-setup.ts';
import { joinExistingWar } from './subject-wars.ts';
import { endWars } from './partition-pacts.ts';
import type { World } from '../types/world';
import type { PoliticalEvent } from '../types/political-events';

export type ExileNation = 'POL' | 'FRA';

export function addVichyIdentity(world: World) {
  const france = world.countries.find((country) => country.id === 'FRA');
  if (!france || world.countries.some((country) => country.id === 'VCH')) return world;
  return {
    ...world,
    countries: [
      ...world.countries,
      {
        ...france,
        id: 'VCH',
        name: '비시 프랑스',
        fullName: '비시 프랑스',
        capital: [3.425, 46.127] as [number, number],
        capitalName: '비시',
        color: '#9c9eaa',
        geometry: undefined,
        playable: false,
        ownedStateIds: [],
        coreStateIds: [],
      },
    ],
  };
}

export function europeNews(
  s: ConstructionState,
  id: string,
  kind: PoliticalEvent['kind'],
  nation: string,
) {
  if (!s.resources?.nations[id]) return s;
  const p = s.politics?.[id] ?? initialPolitics(id);
  return {
    ...s,
    politics: {
      ...s.politics,
      [id]: announce(p, kind, s.tick, undefined, undefined, undefined, nation),
    },
  };
}

export function offerExile(s: ConstructionState, nation: ExileNation) {
  return s.army?.defeated?.includes('GBR') ? s : europeNews(s, 'GBR', 'exile_request', nation);
}

export function establishExile(s: ConstructionState, c: ConstructionContext, nation: ExileNation) {
  if (!s.army?.europe || s.army.europe.exiles?.[nation] || s.army.defeated?.includes('GBR')) return s;
  const london = c.politicalStates?.find((r) => r.ownerId === 'GBR' && r.isCapital);
  const pocket = london?.provinceIds
    .map((id) => c.profiles.get(id))
    .filter(
      (p): p is ProvinceProfile =>
        !!p &&
        !p.victoryPoints &&
        p.urbanTier === 'RURAL' &&
        !p.isCoastal &&
        controller(s.army!, c, p.id) === 'GBR',
    )
    .sort(
      (a, b) =>
        (a.landAreaEstimate ?? Infinity) - (b.landAreaEstimate ?? Infinity) || a.id.localeCompare(b.id),
    )[0];
  if (!pocket) return s;
  const army = structuredClone(s.army);
  const europe = army.europe!;
  europe.exiles = { ...europe.exiles, [nation]: pocket.id };
  army.control[pocket.id] = nation;
  (army.annexed ??= {})[pocket.id] = nation;
  (army.focusCores ??= {})[pocket.id] = nation;
  (army.capitals ??= {})[nation] = pocket.id;
  army.defeated = (army.defeated ?? []).filter((id) => id !== nation);
  for (let i = 0; i < (nation === 'POL' ? 5 : 10); i++) muster(army, nation, pocket.id, 'infantry', []);
  let next: ConstructionState = { ...s, army: registerStartingFormations(army) };
  if (nation === 'FRA')
    for (const enemy of s.resources?.nations.GBR?.atWarWith ?? [])
      next = joinExistingWar(next, nation, enemy);
  return next;
}

export function frenchSettlement(s: ConstructionState, c: ConstructionContext, chooseVichy: boolean) {
  if (!s.army?.europe || s.army.europe.frenchSettlement !== 'pending' || !s.resources) return s;
  const army = structuredClone(s.army);
  army.europe!.frenchSettlement = chooseVichy ? 'vichy' : 'annex';
  const northAfrica = /^(알제리|모로코|튀니지)/;
  const vichy: ProvinceProfile[] = [];
  for (const region of c.politicalStates ?? []) {
    if (region.ownerId !== 'FRA') continue;
    const african = northAfrica.test(region.name);
    for (const id of region.provinceIds) {
      const province = c.profiles.get(id);
      if (!province?.center || (army.annexed?.[id] ?? province.ownerId) !== 'FRA') continue;
      const [x, y] = province.center;
      const mainland = x >= -6 && x < 10 && y >= 41 && y < 52;
      if (!mainland && !african) continue;
      const corsica = mainland && x >= 8.48 && y < 43.12;
      const freeZone =
        mainland &&
        (corsica ||
          (x > (y < 45.3 ? -0.52 : y < 46.65 ? 0.45 : 2.4) &&
            y < (x > 6 ? 46.5 : x > 3 ? 46.9 : 46.75)));
      let holder: string | undefined;
      if (chooseVichy) holder = african || freeZone ? 'VCH' : 'GER';
      else if (corsica || region.name.startsWith('알제리')) holder = 'ITA';
      else if (mainland) holder = 'GER';
      if (!holder) continue;
      army.control[id] = holder;
      (army.annexed ??= {})[id] = holder;
      if (holder === 'VCH') {
        (army.focusCores ??= {})[id] = holder;
        if (!african) vichy.push(province);
      }
    }
  }
  const nations = { ...s.resources.nations };
  if (chooseVichy) {
    nations.VCH ??= newResourceNation();
    (army.subjects ??= {}).VCH = 'GER';
    const distance = (p: ProvinceProfile) => Math.hypot(p.center![0] - 3.425, p.center![1] - 46.127);
    const capital = vichy.sort((a, b) => distance(a) - distance(b))[0];
    if (capital) (army.capitals ??= {}).VCH = capital.id;
  }
  const axis = army.factions?.GER ?? ['GER', 'ITA'];
  const next = endWars({ ...s, army, resources: { ...s.resources, nations } }, 'FRA', axis);
  return chooseVichy ? offerExile(next, 'FRA') : next;
}
