import { initialPopularity } from './politics.ts';
import type { State } from '../types/world';
import type { ConstructionState } from '../types/construction';
import { economyLaws, fiscalPolicies } from './economy.ts';
import { TRADE_LAWS } from '../data/resources.ts';
const valid = (x: number, max: number) => Number.isFinite(x) && x >= 0 && x <= max;
export function restoreGovernment(
  data: ConstructionState,
  state: ConstructionState,
  nations: Set<string>,
  regions: readonly State[] = [],
) {
  for (const id of nations) {
    const e = data.economy?.[id],
      p = data.politics?.[id];
    if (
      e &&
      Object.hasOwn(economyLaws, e.law) &&
      Array.isArray(e.policies) &&
      valid(e.inflation, 100) &&
      valid(e.crashTicks, 120)
    )
      (state.economy ??= {})[id] = {
        ...e,
        policies: [...new Set(e.policies.filter((x) => Object.hasOwn(fiscalPolicies, x)))],
      };
    if (
      !p ||
      !valid(p.power, 500) ||
      !valid(p.legitimacy, 100) ||
      !Array.isArray(p.coalition) ||
      !Array.isArray(p.militancy) ||
      p.militancy.length !== 4 ||
      !p.militancy.every((x) => valid(x, 100))
    )
      continue;
    const b = p.bill;
    const bill =
      b &&
      valid(b.ticks, 28) &&
      valid(b.lobby, 100) &&
      ((b.category === 'trade' && Object.hasOwn(TRADE_LAWS, b.law)) ||
        (b.category === 'economy' && Object.hasOwn(economyLaws, b.law)))
        ? b
        : undefined;
    const owned = new Set(regions.filter((r) => r.controllerId === id).map((r) => r.id));
    const regional = Object.fromEntries(
      Object.entries(p.regional ?? {}).filter(
        ([key, value]) =>
          owned.has(key) &&
          value &&
          valid(value.risk, 100) &&
          Array.isArray(value.popularity) &&
          value.popularity.length === 4 &&
          value.popularity.every((v) => valid(v, 100)) &&
          Math.abs(value.popularity.reduce((sum, v) => sum + v, 0) - 100) < 0.01 &&
          (value.lastAction === undefined || valid(value.lastAction, state.tick)),
      ),
    );
    (state.politics ??= {})[id] = {
      originVersion: p.originVersion === 1 ? 1 : undefined,
      origins:
        Array.isArray(p.origins) && p.origins.length === 4
          ? p.origins.map((origin) => (owned.has(origin) ? origin : ''))
          : undefined,
      regional: Object.keys(regional).length
        ? id === 'SOV' && !Array.isArray(p.origins)
          ? Object.fromEntries(
              Object.entries(regional).map(([key, value]) => [
                key,
                { ...value, popularity: [100, 0, 0, 0] },
              ]),
            )
          : regional
        : undefined,
      rulingBloc:
        typeof p.rulingBloc === 'number' && Number.isInteger(p.rulingBloc) && valid(p.rulingBloc, 3)
          ? p.rulingBloc
          : undefined,
      fascistOrigin: p.fascistOrigin && owned.has(p.fascistOrigin) ? p.fascistOrigin : undefined,
      power: p.power,
      parliamentAbolished: p.parliamentAbolished === true,
      legitimacy: p.legitimacy,
      coalition: p.coalition.filter((x) => Number.isInteger(x) && valid(x, 3)),
      militancy: p.militancy,
      bill,
      result: p.result === '법안 통과' || p.result === '법안 부결' ? p.result : undefined,
      supportVersion: 1,
      popularity:
        id === 'SOV' && !Array.isArray(p.origins)
          ? initialPopularity(id)
          : p.supportVersion === 1 &&
              Array.isArray(p.popularity) &&
              p.popularity.length === 4 &&
              p.popularity.every((x) => valid(x, 100))
            ? p.popularity
            : initialPopularity(id),
    };
  }
}
