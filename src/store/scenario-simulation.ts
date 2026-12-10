import { seedBorderDefense } from '../engine/scenario-defense';
import { ensureScenarioIndustry } from '../engine/construction/initial-industry';
import { createConstructionState } from '../engine/construction/state';
import { startFront } from '../engine/manchurian-front';
import { initializeResources } from '../engine/resource-setup';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { ResourceCache } from './resource-cache';
import { advanceWorldTick } from './world-tick';
import { scenarioDiplomacy } from '../engine/scenario-diplomacy';

export const scenarioYears = [1930, 1936, 1939] as const;
export const scenarioRevision = 2;
export type ScenarioYear = (typeof scenarioYears)[number];
export const scenarioTick = (year: ScenarioYear) =>
  (Date.UTC(year, 0, 1) - Date.UTC(1930, 0, 1)) / 21_600_000;

export function firstScenario(
  context: ConstructionContext,
  targets: Record<string, number>,
  player: string | null,
) {
  const industry = ensureScenarioIndustry(createConstructionState(), context, targets);
  return scenarioDiplomacy(startFront(initializeResources(industry, context), context, player));
}

export function openingScenario(
  context: ConstructionContext,
  targets: Record<string, number>,
  player: string | null,
  snapshot?: ConstructionState,
) {
  const state = snapshot ?? firstScenario(context, targets, player);
  const army = state.army;
  if (!army || !player) return seedBorderDefense(state, context, player);
  const fronts = new Set(
    (army.groups ?? []).filter((g) => g.nation === player && g.plan).map((g) => g.id),
  );
  const groups = army.groups?.map((g) => (fronts.has(g.id) ? { ...g, plan: undefined } : g));
  const corps = army.corps.map((u) =>
    u.group && fronts.has(u.group) && u.planOrder
      ? { ...u, planOrder: undefined, target: undefined, march: undefined }
      : u,
  );
  return seedBorderDefense({ ...state, army: { ...army, groups, corps } }, context, player);
}

export function simulateScenario(
  context: ConstructionContext,
  start: ConstructionState,
  year: ScenarioYear,
  onProgress: (tick: number) => void,
) {
  const limit = scenarioTick(year);
  const cache = new ResourceCache();
  let world = start;
  while (world.tick < limit) {
    world = advanceWorldTick(world, context, 1, null, (s) => cache.read(s, context));
    if (world.tick % 56 === 0) onProgress(world.tick);
  }
  return world;
}
