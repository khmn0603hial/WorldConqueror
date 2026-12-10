import { personIdeologyGrowth } from '../data/characters.ts';
import { assignedPeople } from './characters.ts';
import { TAX_POLICIES } from './tax-policy.ts';
import { chargeFee, feeCost } from './treasury.ts';
import type { ConstructionState } from '../types/construction';
import type { State } from '../types/world';
import { initialPolitics, initialPopularity } from './politics.ts';
import { stateIndustry } from './economy.ts';
import { getShortestDeltaX } from '../utils/mapWrap.ts';

export const UPRISING_MIN_FACTORIES = 5;
export const REGIONAL_ACTION_COST = { march: 10, uprising: 15 };
const normalize = (values: number[]) => {
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map((v) => (total ? (v / total) * 100 : 25));
};
export function rulingBloc(state: ConstructionState, nation: string) {
  const scenario: Record<string, number> = { SOV: 0, ITA: 3, USA: 2, FRA: 2, JPN: 1, GBR: 1, GER: 1 };
  const base = initialPopularity(nation);
  return state.politics?.[nation]?.rulingBloc ?? scenario[nation] ?? base.indexOf(Math.max(...base));
}
export function regionalProfile(state: ConstructionState, region: State) {
  const nation = region.controllerId,
    p = state.politics?.[nation];
  const factories = stateIndustry(state, region.provinceIds);
  const saved = p?.regional?.[region.id];
  const ruling = rulingBloc(state, nation);
  const popularity =
    saved?.popularity ??
    normalize(
      initialPopularity(nation).map(
        (v, i) =>
          v +
          (i === 0 && nation !== 'USA' && nation !== 'SOV' ? Math.min(30, factories * 1.6) : 0) +
          (i === ruling && region.isCapital && nation !== 'SOV' ? 24 : 0),
      ),
    );
  return { popularity, risk: saved?.risk ?? 10, factories, lastAction: saved?.lastAction };
}
export function ideologyOrigins(state: ConstructionState, nation: string, regions: readonly State[]) {
  const own = regions.filter((r) => r.ownerId === nation && r.controllerId === nation);
  if (!own.length) return [];
  const p = state.politics?.[nation];
  const ruling = rulingBloc(state, nation);
  const capital = own.find((r) => r.isCapital) ?? own[0];
  return [0, 1, 2, 3].map((i) => {
    const saved = p?.originVersion === 1 ? p.origins?.[i] : i === 3 ? p?.fascistOrigin : undefined;
    return own.find((r) => r.id === saved) ?? (i === ruling ? capital : undefined);
  });
}

export function setIdeologyOrigin(
  state: ConstructionState,
  nation: string,
  region: State,
  bloc: number,
  regions: readonly State[],
) {
  if (
    !Number.isInteger(bloc) ||
    bloc < 0 ||
    bloc > 3 ||
    region.ownerId !== nation ||
    region.controllerId !== nation ||
    !regions.some((r) => r.id === region.id && r.ownerId === nation && r.controllerId === nation)
  )
    return state;
  const politics = state.politics?.[nation] ?? initialPolitics(nation);
  const origins = ideologyOrigins(state, nation, regions).map((origin, i) =>
    i === bloc ? region.id : (origin?.id ?? ''),
  );
  return {
    ...state,
    politics: { ...state.politics, [nation]: { ...politics, originVersion: 1 as const, origins } },
  };
}

function distance(a: State, b: State) {
  const [x, y] = a.center,
    [tx, ty] = b.center;
  const lon = (getShortestDeltaX(x, tx) * Math.PI) / 180,
    lat = ((ty - y) * Math.PI) / 180;
  const h =
    Math.sin(lat / 2) ** 2 +
    Math.cos((y * Math.PI) / 180) * Math.cos((ty * Math.PI) / 180) * Math.sin(lon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}
function aggregate(regional: NonNullable<ReturnType<typeof initialPolitics>['regional']>) {
  const totals = [0, 0, 0, 0];
  for (const region of Object.values(regional))
    region.popularity.forEach((v, i) => {
      totals[i] += v;
    });
  return normalize(totals);
}
export function processRegionalPolitics(
  state: ConstructionState,
  nation: string,
  regions: readonly State[],
) {
  const own = regions.filter((region) => region.controllerId === nation);
  if (!own.length) return state;
  const politics = state.politics?.[nation] ?? initialPolitics(nation);
  const ruling = rulingBloc(state, nation);
  const origins = ideologyOrigins(state, nation, regions);
  const influence = (index: number, region: State, radius: number) =>
    (() => {
      const origin = origins[index];
      return origin ? 1 / (1 + distance(origin, region) / radius) ** 2 : 0;
    })();
  const regional: NonNullable<typeof politics.regional> = {};
  const unrest = TAX_POLICIES[state.economy?.[nation]?.taxLevel ?? 'STANDARD'].unrest;
  const people = assignedPeople(state, nation);
  const fullUnemployment = (state.nations[nation]?.unemployment ?? 0) >= 100;
  for (const region of own) {
    const profile = regionalProfile(state, region);
    const local = people.filter((p) => p.stateId === region.id);
    const military = local.some((p) => p.role === 'military') ? 12 : 0;
    const target = Math.max(
      0,
      Math.min(100, fullUnemployment ? 100 : 10 + profile.factories * 2.2 + unrest - military),
    );
    const drift = (target - profile.risk) * (fullUnemployment ? 0.2 : 0.025);
    const risk = profile.risk + (drift > 0 ? drift / 5 : drift);
    const democratOrigin = 0.1 * influence(1, region, 900);
    const growth = [
      0.018 * profile.factories + Math.max(0, risk - 10) * 0.009 + 0.08 * influence(0, region, 600),
      (0.16 / (1 + profile.factories * 0.45)) * Math.max(0, 1 - risk / 75) + democratOrigin,
      0.015 + 0.08 * influence(2, region, 700),
      1.35 * influence(3, region, 350),
    ];
    const stress =
      Math.max(0, (state.nations[nation]?.unemployment ?? 0) - 15) * 0.003 +
      (state.economy?.[nation]?.inflation ?? 0) * 0.0008;
    growth[0] += stress;
    growth[3] += stress;
    if (region.isCapital) growth[ruling] += 0.09;
    for (const person of local) growth[person.ideology] += personIdeologyGrowth(person.role);
    growth[ruling] *= legitimacyGrowth(politics.legitimacy);
    for (let i = 0; i < growth.length; i++) if (growth[i] > 0) growth[i] *= 0.1;
    const popularity = normalize(
      profile.popularity.map(
        (v, i) => (v + (nation === 'SOV' || nation === 'USA' ? 0 : 0.002)) * Math.exp(growth[i] / 25),
      ),
    );
    regional[region.id] = { popularity, risk, lastAction: profile.lastAction };
  }
  return {
    ...state,
    politics: {
      ...state.politics,
      [nation]: {
        ...politics,
        originVersion: 1 as const,
        origins: origins.map((r) => r?.id ?? ''),
        rulingBloc: ruling,
        regional,
        popularity: aggregate(regional),
      },
    },
  };
}
export function regionalActionLock(
  state: ConstructionState,
  nation: string,
  region: State | undefined,
  action: keyof typeof REGIONAL_ACTION_COST,
) {
  if (!region || region.controllerId !== nation || region.ownerId !== nation)
    return '자국 주를 선택하세요';
  const p = state.politics?.[nation] ?? initialPolitics(nation);
  const profile = regionalProfile(state, region);
  if (action === 'uprising' && profile.factories < UPRISING_MIN_FACTORIES)
    return `산업 시설 ${UPRISING_MIN_FACTORIES}개 필요`;
  if (profile.lastAction !== undefined && state.tick - profile.lastAction < 28)
    return '이 주에서 7일 후 다시 실행 가능';
  if (p.power < REGIONAL_ACTION_COST[action]) return '정치력 부족';
  if (
    (state.resources?.nations[nation]?.treasury ?? Infinity) < feeCost(state, nation, 'politicalAction')
  )
    return '국고 부족';
  return '';
}
export function applyRegionalAction(
  state: ConstructionState,
  nation: string,
  region: State,
  action: keyof typeof REGIONAL_ACTION_COST,
  regions: readonly State[],
) {
  if (!Object.hasOwn(REGIONAL_ACTION_COST, action) || regionalActionLock(state, nation, region, action))
    return state;
  const p = state.politics?.[nation] ?? initialPolitics(nation);
  const profile = regionalProfile(state, region);
  const paid = chargeFee(state, nation, 'politicalAction', 1);
  if (!paid) return state;
  const bloc = action === 'uprising' ? 0 : 3;
  const regional = Object.fromEntries(
    regions
      .filter((r) => r.controllerId === nation)
      .map((r) => [r.id, p.regional?.[r.id] ?? regionalProfile(state, r)]),
  );
  regional[region.id] = {
    risk: Math.min(100, profile.risk + (action === 'uprising' ? 10 : 0)),
    popularity: normalize(
      profile.popularity.map((v, i) => v + (i === bloc ? (action === 'uprising' ? 38 : 12) : 0)),
    ),
    lastAction: state.tick,
  };
  return {
    ...paid,
    politics: {
      ...paid.politics,
      [nation]: {
        ...p,
        regional,
        popularity: aggregate(regional),
        power: p.power - REGIONAL_ACTION_COST[action],
      },
    },
  };
}

export const legitimacyGrowth = (legitimacy: number) => 0.4 + (0.8 * legitimacy) / 100;
