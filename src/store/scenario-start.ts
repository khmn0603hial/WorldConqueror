import type { ConstructionContext, ConstructionState } from '../types/construction';
import { firstScenario, scenarioTick, type ScenarioYear } from './scenario-simulation';

export async function readScenario(
  year: ScenarioYear,
  fingerprint: string,
  context: ConstructionContext,
  targets: Record<string, number>,
  progress: (value: number) => void,
): Promise<ConstructionState> {
  const end = scenarioTick(year);
  const url = `${import.meta.env.BASE_URL}scenarios/${year}.json?world=${encodeURIComponent(fingerprint)}`;
  try {
    const response = await fetch(url);
    if (response.ok) {
      const { world, state } = (await response.json()) as { world: string; state: ConstructionState };
      if (world === fingerprint && state.tick === end) return state;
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
        resolve(data.snapshot);
      } else if (typeof data.tick === 'number') progress(Math.floor((100 * data.tick) / end));
    };
    worker.postMessage({ context, start: firstScenario(context, targets, null), year });
  });
}
