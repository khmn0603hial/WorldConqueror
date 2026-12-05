import { initialPopularity } from './politics.ts';
import type { ConstructionState } from '../types/construction';
import { economyLaws, fiscalPolicies } from './economy.ts';
import { TRADE_LAWS } from '../data/resources.ts';
const valid = (x: number, max: number) => Number.isFinite(x) && x >= 0 && x <= max;
export function restoreGovernment(
  data: ConstructionState,
  state: ConstructionState,
  nations: Set<string>,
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
    (state.politics ??= {})[id] = {
      power: p.power,
      parliamentAbolished: p.parliamentAbolished === true,
      legitimacy: p.legitimacy,
      coalition: p.coalition.filter((x) => Number.isInteger(x) && valid(x, 3)),
      militancy: p.militancy,
      bill,
      result: p.result === '법안 통과' || p.result === '법안 부결' ? p.result : undefined,
      supportVersion: 1,
      popularity:
        p.supportVersion === 1 &&
        Array.isArray(p.popularity) &&
        p.popularity.length === 4 &&
        p.popularity.every((x) => valid(x, 100))
          ? p.popularity
          : initialPopularity(id),
    };
  }
}
