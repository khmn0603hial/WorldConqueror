import { expansionFocuses, industrialInvestments, type GermanFocus } from '../data/german-focuses.ts';
import { BUILDING_CATALOG } from '../data/buildings.ts';
import type {
  BuildingType,
  ConstructionContext,
  ConstructionState,
  ProvinceProfile,
  SlotBuildingType,
  WorkType,
} from '../types/construction';
import { initialPolitics } from './politics.ts';
import { canConstruct } from './construction/rules.ts';
import { nationState, provinceState } from './construction/state.ts';
import { beneluxTargets, focusAppeal, germanReport } from './german-focus-diplomacy.ts';
import { initialEconomy, setEconomyLaw } from './economy.ts';
import { formAxis } from './scenario-diplomacy.ts';
import { generalForFocus, germanGenerals } from './german-generals.ts';
import { breakGermanSovietPact } from './partition-pacts.ts';

const factoryByFocus: Record<string, BuildingType> = {
  'municipal-infrastructure': 'INFRASTRUCTURE',
  'public-steel': 'HEAVY_SMELTER',
  'crown-railworks': 'INFRASTRUCTURE',
  autobahn: 'CIVILIAN_COMPLEX',
  spandau: 'MILITARY_ARSENAL',
  refineries: 'SYNTHETIC_PLANT',
  waterway: 'MILITARY_ARSENAL',
  airfields: 'AIRBASE',
  reserves: 'MILITARY_ARSENAL',
  'occupied-rails': 'INFRASTRUCTURE',
  gauge: 'SYNTHETIC_PLANT',
  workshops: 'SYNTHETIC_PLANT',
  flak: 'FLAK_BATTERY',
  integration: 'INFRASTRUCTURE',
  fortify: 'FORTIFICATIONS',
};
export const focusIndustry = (id: string) =>
  industrialInvestments.has(id) ? 'MILITARY_ARSENAL' : (factoryByFocus[id] ?? 'CIVILIAN_COMPLEX');
function addFocusIndustry(
  s: ConstructionState,
  c: ConstructionContext,
  id: string,
  building: BuildingType,
) {
  const candidates = [...c.profiles.values()]
    .filter((p) => (s.army?.control[p.id] ?? s.army?.annexed?.[p.id] ?? p.ownerId) === 'GER')
    .sort((a, b) => (b.industryWeight ?? 0) - (a.industryWeight ?? 0));
  const investment = industrialInvestments.has(id);
  let next = s;
  for (let i = 0; i < (investment ? 10 : 1); i++) {
    const site = candidates.find((p) => canConstruct(next, c, 'GER', p.id, building).ok);
    if (!site) break;
    next = grantIndustry(next, c, site, building, investment ? undefined : id);
  }
  return next;
}
function grantIndustry(
  s: ConstructionState,
  c: ConstructionContext,
  site: ProvinceProfile,
  building: BuildingType,
  focus?: string,
) {
  const current = provinceState(s, c, site.id);
  const province = { ...current, works: { ...current.works }, factorySlots: [...current.factorySlots] };
  const nation = nationState(s, 'GER');
  const counts = { ...nation.buildingCounts };
  if (BUILDING_CATALOG[building].isSlotBuilding) {
    const type = building as SlotBuildingType;
    province.factorySlots.push({
      id: focus ? 'focus-' + focus : 'factory-job-' + s.nextId,
      type,
      costIC: BUILDING_CATALOG[building].costIC,
      completedAt: s.tick,
    });
    counts[type]++;
  } else if (building === 'INFRASTRUCTURE') province.infrastructure++;
  else province.works[building as Exclude<WorkType, 'INFRASTRUCTURE'>]++;
  return {
    ...s,
    nextId: s.nextId + (!focus && BUILDING_CATALOG[building].isSlotBuilding ? 1 : 0),
    provinces: { ...s.provinces, [site.id]: province },
    nations: { ...s.nations, GER: { ...nation, buildingCounts: counts } },
  };
}
export function applyGermanFocus(s: ConstructionState, c: ConstructionContext, node: GermanFocus) {
  if (!s.resources?.nations.GER || s.army?.defeated?.includes('GER')) return s;
  let next = node.id === 'axis-charter' ? formAxis(s) : s;
  if (node.id === 'benelux-bypass' || node.id === 'barbarossa') {
    const government = s.politics?.GER ?? initialPolitics('GER');
    const targets = node.id === 'barbarossa' ? ['SOV'] : beneluxTargets(s, c);
    if (!targets.length) return s;
    const state = node.id === 'barbarossa' ? breakGermanSovietPact(next) : next;
    next = {
      ...state,
      politics: {
        ...state.politics,
        GER: {
          ...government,
          warJustifications: [...new Set([...(government.warJustifications ?? []), ...targets])],
        },
      },
    };
  }
  if (node.category === 'politics') {
    const p = s.politics?.GER ?? initialPolitics('GER');
    const supported = node.branch === undefined ? (p.rulingBloc ?? 1) : [3, 1, 0, 2][node.branch];
    const support = node.id === 'mandate' ? 12 : node.id === 'unbroken' ? 6 : 2;
    const popularity = (p.popularity ?? [20, 35, 35, 10]).map(
      (value, i) => value + (i === supported ? support : 0),
    );
    const sum = popularity.reduce((a, b) => a + b, 0);
    const updated = {
      ...p,
      power: Math.min(1000, p.power + (node.id === 'mandate' ? 100 : 25)),
      legitimacy: Math.min(
        100,
        Math.max(0, p.legitimacy + (node.id === 'mandate' ? -3 : node.id === 'unbroken' ? 8 : 3)),
      ),
      popularity: popularity.map((v) => (100 * v) / sum),
      ...(node.id === 'mandate' ? { rulingBloc: 3, parliamentAbolished: true } : {}),
    };
    next = { ...s, politics: { ...s.politics, GER: updated } };
    if (node.id === 'bank-stabilization') {
      const economy = s.economy?.GER ?? initialEconomy('GER');
      next = {
        ...next,
        economy: { ...s.economy, GER: { ...economy, inflation: Math.max(0, economy.inflation - 6) } },
      };
    }
    if (node.id === 'total-war') next = setEconomyLaw(next, 'GER', 'TOTAL_MOB');
    if (node.id === 'administration' && next.army?.occupation)
      next = {
        ...next,
        army: {
          ...next.army,
          occupation: Object.fromEntries(
            Object.entries(next.army.occupation).map(([key, value]) => [
              key,
              key.startsWith('GER:')
                ? { ...value, resistance: Math.max(0, value.resistance - 10) }
                : value,
            ]),
          ),
        },
      };
  }
  if (node.category === 'industry') {
    next = addFocusIndustry(next, c, node.id, focusIndustry(node.id));
    const nation = nationState(next, 'GER');
    next = {
      ...next,
      nations: {
        ...next.nations,
        GER: { ...nation, unemployment: Math.max(0, nation.unemployment - 1) },
      },
    };
    const resources = next.resources;
    const germany = resources?.nations.GER;
    if (resources && germany)
      next = {
        ...next,
        resources: {
          ...resources,
          nations: {
            ...resources.nations,
            GER: {
              ...germany,
              stockpile: {
                ...germany.stockpile,
                OIL: germany.stockpile.OIL + 60,
                STEEL: (germany.stockpile.STEEL ?? 0) + 40,
              },
            },
          },
        },
      };
  }
  const appeal = focusAppeal(next, node.id);
  if (appeal && next.germanFocus)
    next = {
      ...next,
      germanFocus: { ...next.germanFocus, appeals: [...next.germanFocus.appeals, appeal] },
    };
  if (expansionFocuses.has(node.id))
    next = { ...next, worldTension: Math.min(100, (next.worldTension ?? 0) + 25) };
  if (next.army && generalForFocus(node.id))
    next = { ...next, army: germanGenerals(next.army, [node.id]) };
  return germanReport(next, node.id, node.name + ' 완료');
}
