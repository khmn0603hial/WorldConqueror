import type { ConstructionContext } from '../types/construction';
import { crossesRiver } from './combat-geography.ts';
import { edgeKey } from './railway.ts';

const crossings = new WeakMap<ConstructionContext, Map<string, boolean>>();
export function supplyTerrainFactor(c: ConstructionContext, from: string, to: string, rail = false) {
  let cache = crossings.get(c);
  if (!cache) {
    cache = new Map();
    crossings.set(c, cache);
  }
  const a = c.profiles.get(from);
  const b = c.profiles.get(to);
  const key = edgeKey(from, to);
  let river = cache.get(key);
  if (river === undefined) {
    river = crossesRiver(a?.center, b?.center, c.rivers);
    cache.set(key, river);
  }
  const mountain = b?.mountain ? (rail ? 0.9 : 0.7) : 1;
  return mountain * (river ? (rail ? 0.95 : 0.85) : 1);
}
