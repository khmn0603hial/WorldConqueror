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
  const state = scenarioDiplomacy(startFront(initializeResources(industry, context), context, player));
  return player ? seedBorderDefense(state, context) : state;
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
