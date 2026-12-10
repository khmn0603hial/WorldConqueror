import type { Corps } from '../types/army';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { crossesRiver } from './combat-geography.ts';
import { formationStats } from './formation-stats.ts';

export const frontHolder = (s: ConstructionState, c: ConstructionContext, id: string) =>
  s.army?.control[id] ?? s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId;

function strength(units: readonly Corps[]) {
  let attack = 0;
  let defense = 0;
  for (const unit of units) {
    const stats = unit.formation && formationStats(unit.formation);
    const readiness = (Math.max(15, unit.org) * unit.strength * (unit.personnel ?? 100)) / 1_000_000;
    attack +=
      ((stats ? stats.soft + stats.hard / 3 : 12) + (unit.support.includes('artillery') ? 5 : 0)) *
      readiness;
    defense += (stats?.defense ?? 19) * readiness;
  }
  return { attack, defense };
}

export function frontPosture(own: readonly Corps[], enemy: readonly Corps[]) {
  if (!enemy.length) return 'offensive';
  const a = strength(own),
    b = strength(enemy);
  const count = enemy.length / Math.max(1, own.length);
  const force = Math.max(b.attack / Math.max(1, a.attack), b.defense / Math.max(1, a.defense));
  if (count >= 2.5 || force >= 2) return 'depth';
  if (count >= 1.35 || force > 1.05) return 'hold';
  return 'offensive';
}

export function strategicAdvance(
  s: ConstructionState,
  c: ConstructionContext,
  front: string[],
  enemy: string,
) {
  const queue = front.map((id) => ({ id, depth: 0 }));
  const prior = new Map(front.map((id) => [id, '']));
  let best: { id: string; score: number } | undefined;
  for (let i = 0; i < queue.length; i++) {
    const { id, depth } = queue[i];
    const profile = c.profiles.get(id);
    if (!profile) continue;
    if (depth) {
      const province = s.provinces[id];
      const industry =
        province?.factorySlots.filter(
          (f) => f.type === 'CIVILIAN_COMPLEX' || f.type === 'MILITARY_ARSENAL' || f.type === 'SHIPYARD',
        ).length ?? 0;
      const value =
        (profile.victoryPoints ?? 0) * 18 + industry * 7 + (province?.works.NAVAL_PORT ?? 0) * 2;
      const score = value / (1 + (depth - 1) * 0.14) - depth * 0.25;
      if (!best || score > best.score) best = { id, score };
    }
    if (depth === 8) continue;
    for (const next of profile.neighborIds) {
      if (prior.has(next) || frontHolder(s, c, next) !== enemy) continue;
      prior.set(next, id);
      queue.push({ id: next, depth: depth + 1 });
    }
  }
  const route: string[] = [];
  for (let id = best?.id; id; id = prior.get(id)) route.push(id);
  return route.reverse();
}

const riverCache = new WeakMap<ConstructionContext, Map<string, boolean>>();
function riverEdge(c: ConstructionContext, from: string, to: string) {
  if (!c.rivers?.length) return false;
  let cache = riverCache.get(c);
  if (!cache) riverCache.set(c, (cache = new Map()));
  const key = from < to ? `${from}|${to}` : `${to}|${from}`;
  if (!cache.has(key))
    cache.set(key, crossesRiver(c.profiles.get(from)?.center, c.profiles.get(to)?.center, c.rivers));
  return cache.get(key) === true;
}

export function defensiveTerrain(c: ConstructionContext, id: string, toward: ReadonlySet<string>) {
  const p = c.profiles.get(id);
  const river = p?.neighborIds.some((next) => toward.has(next) && riverEdge(c, id, next));
  return (p?.mountain ? 4 : 0) + (river ? 5 : 0);
}

export function depthDefense(
  s: ConstructionState,
  c: ConstructionContext,
  front: string[],
  friendly: (nation?: string) => boolean,
  available: number,
) {
  const exposed = new Set(front);
  const rear = new Set(
    front
      .flatMap((id) => c.profiles.get(id)?.neighborIds ?? [])
      .filter((id) => !exposed.has(id) && friendly(frontHolder(s, c, id))),
  );
  const rank = new Map([...rear].map((id) => [id, defensiveTerrain(c, id, exposed)]));
  const strongest = [...rear].sort((a, b) => rank.get(b)! - rank.get(a)! || a.localeCompare(b))[0];
  if (!strongest || !rank.get(strongest)) return [];
  const line = [strongest];
  rear.delete(strongest);
  while (line.length < available) {
    const first = line[0],
      last = line.at(-1)!;
    const extensions = [first, last]
      .flatMap((end) =>
        (c.profiles.get(end)?.neighborIds ?? []).filter((id) => rear.has(id)).map((id) => ({ id, end })),
      )
      .sort((a, b) => rank.get(b.id)! - rank.get(a.id)!);
    const best = extensions[0];
    if (!best) break;
    if (best.end === first) line.unshift(best.id);
    else line.push(best.id);
    rear.delete(best.id);
  }
  return line;
}
