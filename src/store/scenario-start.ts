import type { ConstructionContext, ConstructionState } from '../types/construction';
import { prepare1939Diplomacy } from '../engine/europe-war';
import { applyScenarioFocusAdditions } from '../engine/scenario-focus';
import { seedScenarioArmies } from '../engine/scenario-armies';
import { seedScenarioItalianIndustry } from '../engine/scenario-industry-overlay';
import { firstScenario, scenarioRevision, scenarioTick, type ScenarioYear } from './scenario-simulation';
import { seedWesternSupply1939 } from '../engine/scenario-western-supply';

export async function readScenario(
  year: ScenarioYear,
  fingerprint: string,
  context: ConstructionContext,
  targets: Record<string, number>,
  progress: (value: number) => void,
): Promise<ConstructionState> {
  const end = scenarioTick(year);
  const prepare = (state: ConstructionState) => {
    const focuses = applyScenarioFocusAdditions(state, context, year);
    const ready = seedScenarioItalianIndustry(seedScenarioArmies(focuses, context, year), context, year);
    return year === 1939 ? seedWesternSupply1939(prepare1939Diplomacy(ready), context) : ready;
  };
  const url = `${import.meta.env.BASE_URL}scenarios/${year}.json?world=${encodeURIComponent(fingerprint)}&v=${scenarioRevision}`;
  try {
    const response = await fetch(url);
    if (response.ok) {
      const { world, revision, state } = (await response.json()) as {
        world: string;
        revision?: number;
        state: ConstructionState;
      };
      if (world === fingerprint && revision === scenarioRevision && state.tick === end)
        return prepare(state);
    }
  } catch {
    // The local build can regenerate snapshots from its own rules.
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./scenario-worker.ts', import.meta.url), { type: 'module' });
    const fail = (error: string) => {
      worker.terminate();
      reject(new Error(error));
    };
    worker.onerror = (event) => fail(event.message);
    worker.onmessage = ({ data }) => {
      if (data.error) fail(data.error);
      else if (data.snapshot) {
        worker.terminate();
        resolve(prepare(data.snapshot));
      } else if (typeof data.tick === 'number') progress(Math.floor((100 * data.tick) / end));
    };
    worker.postMessage({ context, start: firstScenario(context, targets, null), year });
  });
}
