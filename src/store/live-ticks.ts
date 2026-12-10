import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { TickResponse, TickRequest } from './world-tick-worker';

export const TICK_TIMEOUT_MS = 8000;
type TickOutcome = { state: ConstructionState; local?: true } | { error: string };
type ComputeTick = (state: ConstructionState, player: string | null) => ConstructionState;

export class LiveTicks {
  private worker?: Worker;
  private remote?: ConstructionState;
  private busy = false;
  private synchronous = false;
  private retried = false;

  private readonly context: ConstructionContext;
  readonly compute: ComputeTick;
  constructor(context: ConstructionContext, compute: ComputeTick) {
    this.context = context;
    this.compute = compute;
  }

  request(state: ConstructionState, player: string, commit: (result: TickOutcome) => void) {
    if (this.busy) return;
    if (this.synchronous) {
      let next: ConstructionState;
      try {
        next = this.compute(state, player);
      } catch (error) {
        commit({ error: String(error) });
        return;
      }
      commit({ state: next, local: true });
      return;
    }

    const initial = !this.worker;
    let worker: Worker;
    try {
      worker = this.worker ??= new Worker(new URL('./world-tick-worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      this.synchronous = true;
      return;
    }
    this.busy = true;
    const clear = () => {
      clearTimeout(watchdog);
      this.busy = false;
    };
    const stop = () => {
      clear();
      worker.terminate();
      this.worker = this.remote = undefined;
    };
    const useFallback = () => {
      if (this.worker !== worker) return;
      stop();
      this.synchronous = true;
    };
    const watchdog = setTimeout(() => {
      if (this.worker !== worker) return;
      stop();
      if (!this.retried) {
        this.retried = true;
        return;
      }
      this.retried = false;
      commit({ error: '시간 계산 응답이 지연되었습니다.' });
    }, TICK_TIMEOUT_MS);

    worker.onerror = useFallback;
    worker.onmessageerror = useFallback;
    worker.onmessage = ({ data }: MessageEvent<TickResponse>) => {
      if (this.worker !== worker) return;
      if (!data.patch) {
        stop();
        this.retried = false;
        commit({ error: data.error ?? '시간 계산 결과를 받지 못했습니다.' });
        return;
      }
      clear();
      this.retried = false;
      this.remote = { ...state, ...data.patch };
      commit({ state: this.remote });
    };
    try {
      worker.postMessage({
        context: initial ? this.context : undefined,
        state: state === this.remote ? undefined : state,
        player,
      } satisfies TickRequest);
    } catch {
      useFallback();
    }
  }
}
