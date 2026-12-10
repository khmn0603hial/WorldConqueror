import type { ConstructionContext } from '../types/construction';
import { crossesRiver } from './combat-geography.ts';
import { edgeKey } from './railway.ts';

const crossings = new WeakMap<ConstructionContext, Map<string, boolean>>();
const factors = new WeakMap<ConstructionContext, Map<string, number>>();
const supplySeasons = [
  { name: '겨울', factor: 0.5 },
  { name: '봄', factor: 0.85 },
  { name: '여름', factor: 1 },
  { name: '가을', factor: 0.9 },
];

export const supplyMonth = (tick: number) =>
  new Date(Date.UTC(1930, 0, 1) + tick * 21_600_000).getUTCMonth();

export function supplySeason(latitude: number, month: number) {
  return supplySeasons[Math.floor(((month + (latitude < 0 ? 7 : 1)) % 12) / 3)];
}

export function seasonalSupply(c: ConstructionContext, id: string, month: number) {
  const profile = c.profiles.get(id);
  const latitude = profile?.latitude ?? profile?.center?.[1];
  return latitude === undefined ? 1 : supplySeason(latitude, month).factor;
}

export function supplyTerrainFactor(c: ConstructionContext, from: string, to: string, rail = false) {
  let weights = factors.get(c);
  if (!weights) {
    weights = new Map();
    factors.set(c, weights);
  }
  const direction = from + '>' + to + (rail ? '/r' : '');
  const found = weights.get(direction);
  if (found !== undefined) return found;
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
  const value = mountain * (river ? (rail ? 0.95 : 0.85) : 1);
  weights.set(direction, value);
  return value;
}
