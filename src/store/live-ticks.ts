import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { TickResponse, TickRequest } from './world-tick-worker';

export class LiveTicks {
  private worker?: Worker;
  private remote?: ConstructionState;
  private busy = false;
  private failed = false;

  constructor(private readonly context: ConstructionContext) {}

  request(state: ConstructionState, player: string, commit: (s?: ConstructionState) => void) {
    if (this.busy) return;
    if (this.failed) {
      commit();
      return;
    }
    const initial = !this.worker;
    try {
      const worker = (this.worker ??= new Worker(new URL('./world-tick-worker.ts', import.meta.url), {
        type: 'module',
      }));
      this.busy = true;
      const fail = () => {
        this.failed = true;
        this.busy = false;
        worker.terminate();
        commit();
      };
      worker.onerror = fail;
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }: MessageEvent<TickResponse>) => {
        this.busy = false;
        if (!data.patch) {
          fail();
          return;
        }
        this.remote = { ...state, ...data.patch };
        commit(this.remote);
      };
      worker.postMessage({
        context: initial ? this.context : undefined,
        state: state === this.remote ? undefined : state,
        player,
      } satisfies TickRequest);
    } catch {
      this.failed = true;
      this.busy = false;
      this.worker?.terminate();
      commit();
    }
  }
}
