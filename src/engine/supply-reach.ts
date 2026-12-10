import type { ConstructionContext, ConstructionState } from '../types/construction';
import { supplyAccess, supplyTech } from './railway.ts';
import { supplyTerrainFactor } from './supply-terrain.ts';

type Coverage = { id: string; factor: number; ceiling: number };
const baseFalloff = [100, 100, 100, 60, 30, 12, 4];
const geography = new WeakMap<ConstructionContext, Map<string, { id: string; factor: number }[]>>();
const networks = new WeakMap<
  ConstructionContext,
  {
    territory: string;
    nations: Map<string, { policy: string; hubs: Map<string, Coverage[]> }>;
  }
>();

function weightedNeighbors(context: ConstructionContext, id: string) {
  let map = geography.get(context);
  if (!map) geography.set(context, (map = new Map()));
  let neighbors = map.get(id);
  if (!neighbors) {
    neighbors = (context.profiles.get(id)?.neighborIds ?? []).map((next) => ({
      id: next,
      factor: supplyTerrainFactor(context, id, next),
    }));
    map.set(id, neighbors);
  }
  return neighbors;
}

function reach(
  context: ConstructionContext,
  hub: string,
  level: number,
  allowed: (id: string) => boolean,
) {
  const falloff = [100, ...Array<number>(level).fill(100), ...baseFalloff.slice(1)];
  const result: Coverage[] = [];
  const best = new Map<string, number>();
  let frontier = new Map([[hub, 1]]);
  for (const [dist, ceiling] of falloff.entries()) {
    if (!frontier.size) break;
    const next = new Map<string, number>();
    for (const [id, factor] of frontier) {
      if (factor <= (best.get(id) ?? 0)) continue;
      best.set(id, factor);
      result.push({ id, factor, ceiling });
      if (dist + 1 === falloff.length) continue;
      for (const edge of weightedNeighbors(context, id)) {
        if (!allowed(edge.id)) continue;
        const strength = factor * edge.factor;
        if (strength > Math.max(best.get(edge.id) ?? 0, next.get(edge.id) ?? 0))
          next.set(edge.id, strength);
      }
    }
    frontier = next;
  }
  return result;
}

export function supplyReach(state: ConstructionState, context: ConstructionContext) {
  const territory = JSON.stringify([state.army?.control, state.army?.subjects]);
  let network = networks.get(context);
  if (network?.territory !== territory) {
    network = { territory, nations: new Map() };
    networks.set(context, network);
  }
  const { nations } = network;
  const byNation = new Map<string, { level: number; hubs: Map<string, Coverage[]> }>();
  return (nation: string, hub: string) => {
    let plan = byNation.get(nation);
    if (!plan) {
      const level = supplyTech(state, nation);
      const relations = state.resources?.nations[nation];
      const policy = JSON.stringify([level, relations?.atWarWith, relations?.transitAllies]);
      const previous = nations.get(nation);
      const hubs = previous?.policy === policy ? previous.hubs : new Map<string, Coverage[]>();
      if (previous?.policy !== policy) nations.set(nation, { policy, hubs });
      plan = { level, hubs };
      byNation.set(nation, plan);
    }
    let covered = plan.hubs.get(hub);
    if (!covered) {
      covered = reach(context, hub, plan.level, (id) => supplyAccess(state, context, nation, id));
      plan.hubs.set(hub, covered);
    }
    return covered;
  };
}
