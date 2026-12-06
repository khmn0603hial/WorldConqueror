import { ECONOMY_HISTORY_DAYS } from './economy-history.ts';
import { eventModifier } from './weekly-effects.ts';
import { assignedPeople } from './characters.ts';
import { TAX_POLICIES } from './tax-policy.ts';
import { startingInflation } from '../data/inflation.ts';
import { chargeFee } from './treasury.ts';
import { concessionActive } from './parliament.ts';
import type { EconomyLaw, EconomyState, FiscalPolicy } from '../types/economy';
import type { ConstructionContext, ConstructionState, BuildingType } from '../types/construction';
export const economyLaws = {
  DEPRESSION: { name: '대공황 침체', goods: 0.45, military: 0 },
  CIVILIAN: { name: '민수 중심 경제', goods: 0.3, military: 0 },
  PARTIAL_MOB: { name: '부분 동원령', goods: 0.2, military: 0.1 },
  WAR_ECONOMY: { name: '전시 경제', goods: 0.15, military: 0.2 },
  TOTAL_MOB: { name: '총동원령', goods: 0.1, military: 0.3 },
};
export const fiscalPolicies = {
  PUBLIC_WORKS: '공공 토목 사업',
  DEFICIT_BONDS: '전시 국채',
  AUSTERITY: '긴축 재정',
};
export const initialEconomy = (id: string): EconomyState => ({
  law: Object.hasOwn(startingInflation, id) ? 'DEPRESSION' : 'CIVILIAN',
  taxLevel: 'STANDARD',
  policies: [],
  inflation: startingInflation[id] ?? 0,
  inflationHistory: [{ day: 0, rate: startingInflation[id] ?? 0 }],
  crashTicks: 0,
});
export function consumerGoodsShare(state: ConstructionState, id: string) {
  const economy = state.economy?.[id];
  const base = economy ? economyLaws[economy.law].goods : 0;
  const concession = concessionActive(state, id, 'WELFARE_SUBSIDY') ? 0.005 : 0;
  return Math.max(0, Math.min(1, base + concession + eventModifier(economy, state.tick, 'goods')));
}
export function economyAllocation(
  state: ConstructionState,
  context: ConstructionContext,
  id: string,
  totalFactories?: number,
) {
  const economy = state.economy?.[id];
  const total =
    totalFactories ??
    (context.resourceGeography
      ? Object.values(state.provinces).reduce(
          (n, p) =>
            n +
            (context.resourceGeography?.provinces[p.id]?.controllerId === id
              ? p.factorySlots.filter((f) => f.type === 'CIVILIAN_COMPLEX').length
              : 0),
          0,
        )
      : (state.nations[id]?.buildingCounts.CIVILIAN_COMPLEX ?? 0));
  const goods = Math.ceil(total * consumerGoodsShare(state, id));
  const rent =
    state.resources?.deals.reduce((sum, d) => sum + (d.importerId === id ? d.paidCivilianIC : 0), 0) ??
    0;
  const trade = Math.min(total - goods, rent);
  const remainder = Math.max(0, total - goods - rent);
  const works = economy?.policies.includes('PUBLIC_WORKS') ? Math.ceil(remainder * 0.2) : 0;
  const frozen =
    economy?.crashTicks || economy?.financialCrisis ? Math.ceil((remainder - works) / 2) : 0;
  return { total, goods, trade, works, frozen, available: remainder - works - frozen };
}
export function economySpeed(state: ConstructionState, id: string, type?: BuildingType) {
  const e = state.economy?.[id];
  const concession = concessionActive(state, id, 'TAX_CUT') ? 0.99 : 1;
  if (!e) return concession;
  const military =
    type &&
    [
      'MILITARY_ARSENAL',
      'FORTIFICATIONS',
      'AIRBASE',
      'FLAK_BATTERY',
      'RADAR_TOWER',
      'NAVAL_PORT',
    ].includes(type);
  return (
    concession *
    Math.max(0, 1 + eventModifier(e, state.tick, 'construction')) *
    (1 +
      (e.law === 'DEPRESSION' ? -0.25 : military ? economyLaws[e.law].military : 0) +
      (e.policies.includes('DEFICIT_BONDS') ? 0.2 : 0) -
      (e.policies.includes('AUSTERITY') ? 0.15 : 0))
  );
}
export function economyLock(state: ConstructionState, id: string, law: EconomyLaw) {
  const unemployment = state.nations[id]?.unemployment ?? 20;
  const war = !!state.resources?.nations[id]?.atWarWith.length;
  if (law === 'CIVILIAN' && state.economy?.[id]?.law === 'DEPRESSION' && unemployment >= 15)
    return '실업률 15% 미만 필요';
  if (law === 'PARTIAL_MOB' && !war && unemployment >= 15) return '실업률 15% 미만 또는 전쟁 필요';
  if (law === 'WAR_ECONOMY' && !war && !['SOV', 'ITA', 'JPN'].includes(id)) return '전쟁 상태 필요';
  if (law === 'TOTAL_MOB' && !war) return '전쟁 상태 필요';
  return '';
}
export function setEconomyLaw(state: ConstructionState, id: string, law: EconomyLaw): ConstructionState {
  if (!Object.hasOwn(economyLaws, law) || economyLock(state, id, law)) return state;
  return {
    ...state,
    economy: { ...state.economy, [id]: { ...(state.economy?.[id] ?? initialEconomy(id)), law } },
  };
}
export function toggleFiscalPolicy(
  state: ConstructionState,
  id: string,
  policy: FiscalPolicy,
): ConstructionState {
  if (!Object.hasOwn(fiscalPolicies, policy)) return state;
  const e = state.economy?.[id] ?? initialEconomy(id);
  const policies = e.policies.includes(policy)
    ? e.policies.filter((p) => p !== policy)
    : [...e.policies, policy];
  const paid = e.policies.includes(policy) ? state : chargeFee(state, id, 'fiscalPolicy', 1);
  return paid ? { ...paid, economy: { ...paid.economy, [id]: { ...e, policies } } } : state;
}
export function fiscalEffects(e: EconomyState) {
  const inflation =
    (e.policies.includes('DEFICIT_BONDS') ? 0.25 : 0) - (e.policies.includes('AUSTERITY') ? 0.4 : 0);
  const unemployment =
    (e.law === 'DEPRESSION' ? 0.02 : 0) +
    (0.3 - economyLaws[e.law].goods) * 0.05 +
    TAX_POLICIES[e.taxLevel ?? 'STANDARD'].unemployment -
    (e.policies.includes('PUBLIC_WORKS') ? 0.18 : 0);
  return {
    inflation: inflation < 0 ? inflation * 0.1 : inflation,
    unemployment: unemployment < 0 ? unemployment * 0.1 : unemployment,
  };
}
export function processEconomyTick(state: ConstructionState, id: string): ConstructionState {
  const e = state.economy?.[id] ?? initialEconomy(id),
    nation = state.nations[id];
  if (!nation) return state;
  const delta = fiscalEffects(e),
    unemployment = Math.max(0, Math.min(100, nation.unemployment + delta.unemployment));
  const minister = assignedPeople(state, id).some((p) => p.role === 'minister');
  let inflation = Math.max(0, e.inflation + delta.inflation - (minister ? 0.02 : 0)),
    crashTicks = Math.max(0, e.crashTicks - 1);
  let policies = e.policies;
  const financialCrisis = e.financialCrisis || (inflation >= 100 ? true : undefined);
  if (financialCrisis) {
    inflation = 100;
    policies = policies.filter((p) => p !== 'DEFICIT_BONDS');
  }
  const weeklyModifiers = e.weeklyModifiers?.filter((m) => m.until > state.tick);
  const day = Math.floor(state.tick / 4);
  const previous = e.inflationHistory ?? [{ day, rate: e.inflation }];
  const inflationHistory =
    previous.at(-1)?.day === day
      ? previous
      : [
          ...previous.filter((point) => point.day > day - ECONOMY_HISTORY_DAYS),
          { day, rate: inflation },
        ];
  return {
    ...state,
    economy: {
      ...state.economy,
      [id]: {
        ...e,
        inflation,
        crashTicks,
        policies,
        inflationHistory,
        financialCrisis,
        weeklyModifiers,
      },
    },
    nations: { ...state.nations, [id]: { ...nation, unemployment } },
  };
}

const industrialTypes = new Set<BuildingType>([
  'CIVILIAN_COMPLEX',
  'MILITARY_ARSENAL',
  'HEAVY_SMELTER',
  'POWER_STATION',
  'SYNTHETIC_PLANT',
  'SHIPYARD',
]);
export function stateIndustry(state: ConstructionState, provinceIds: readonly string[]) {
  return provinceIds.reduce(
    (sum, id) =>
      sum +
      (state.provinces[id]?.factorySlots.filter((factory) => industrialTypes.has(factory.type)).length ??
        0),
    0,
  );
}
