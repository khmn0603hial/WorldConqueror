import type { ConstructionContext, ConstructionState } from '../types/construction';
import { simulateScenario, type ScenarioYear } from './scenario-simulation';

self.onmessage = ({
  data,
}: MessageEvent<{
  context: ConstructionContext;
  start: ConstructionState;
  year: ScenarioYear;
}>) => {
  try {
    const snapshot = simulateScenario(data.context, data.start, data.year, (tick) =>
      self.postMessage({ tick }),
    );
    self.postMessage({ snapshot });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
