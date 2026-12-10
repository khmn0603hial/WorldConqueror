import type { ConstructionContext, ConstructionState } from '../types/construction';
import { clampProductionFactories } from '../engine/production';
import { ResourceCache } from './resource-cache';
import { advanceWorldTick } from './world-tick';

export interface TickRequest {
  context?: ConstructionContext;
  state?: ConstructionState;
  player: string;
}
export interface TickResponse {
  patch?: Partial<ConstructionState>;
  error?: string;
}

let context: ConstructionContext;
let state: ConstructionState;
const cache = new ResourceCache();
self.onmessage = ({ data }: MessageEvent<TickRequest>) => {
  try {
    context = data.context ?? context;
    state = data.state ?? state;
    let next = advanceWorldTick(state, context, 1, data.player, (s) => cache.read(s, context));
    if (next.production && next.resources) {
      const production = clampProductionFactories(cache.read(next, context), next.production);
      if (production !== next.production) next = { ...next, production };
    }
    const patch = Object.fromEntries(
      (Object.keys(next) as (keyof ConstructionState)[])
        .filter((key) => state[key] !== next[key])
        .map((key) => [key, next[key]]),
    );
    state = next;
    self.postMessage({ patch } satisfies TickResponse);
  } catch (error) {
    self.postMessage({ error: String(error) } satisfies TickResponse);
  }
};
