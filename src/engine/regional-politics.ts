import type { ConstructionState } from '../types/construction';
import type { State } from '../types/world';
import { initialPolitics, initialPopularity } from './politics.ts';
import { stateIndustry } from './economy.ts';
import { getShortestDeltaX } from '../utils/mapWrap.ts';

export const UPRISING_MIN_FACTORIES = 5;
export const REGIONAL_ACTION_COST = { march: 10, uprising: 15 };
const normalize = (values: number[]) => {
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map((v) => (total ? (v * 100) / total : 25));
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
          (i === 0 ? Math.min(30, factories * 1.6) : 0) +
          (i === ruling && region.isCapital ? 24 : 0),
      ),
    );
  return { popularity, risk: saved?.risk ?? 10, factories, lastAction: saved?.lastAction };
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
  const capital = own.find((region) => region.isCapital);
  const origin =
    own.find((region) => region.id === politics.fascistOrigin) ?? (ruling === 3 ? capital : undefined);
  const regional: NonNullable<typeof politics.regional> = {};
  for (const region of own) {
    const profile = regionalProfile(state, region);
    const target = Math.min(95, 10 + profile.factories * 2.2);
    const risk = profile.risk + (target - profile.risk) * 0.025;
    const democratOrigin = ruling === 1 && capital ? 0.1 / (1 + distance(capital, region) / 900) : 0;
    const growth = [
      0.018 * profile.factories + Math.max(0, risk - 10) * 0.009,
      (0.16 / (1 + profile.factories * 0.45)) * Math.max(0, 1 - risk / 75) + democratOrigin,
      region.isCapital && ruling === 2 ? 0.08 : 0.015,
      origin ? 1.35 / (1 + distance(origin, region) / 350) ** 2 : 0.005,
    ];
    if (region.isCapital) growth[ruling] += 0.09;
    const popularity = normalize(
      profile.popularity.map((v, i) => (v + 0.002) * Math.exp(growth[i] / 25)),
    );
    regional[region.id] = { popularity, risk, lastAction: profile.lastAction };
  }
  return {
    ...state,
    politics: {
      ...state.politics,
      [nation]: { ...politics, rulingBloc: ruling, regional, popularity: aggregate(regional) },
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
  if (action === 'march' && p.fascistOrigin === region.id) return '이미 발원주입니다';
  if (profile.lastAction !== undefined && state.tick - profile.lastAction < 28)
    return '이 주에서 7일 후 다시 실행 가능';
  if (p.power < REGIONAL_ACTION_COST[action]) return '정치력 부족';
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
    ...state,
    politics: {
      ...state.politics,
      [nation]: {
        ...p,
        regional,
        popularity: aggregate(regional),
        power: p.power - REGIONAL_ACTION_COST[action],
        fascistOrigin: action === 'march' ? region.id : p.fascistOrigin,
      },
    },
  };
}
