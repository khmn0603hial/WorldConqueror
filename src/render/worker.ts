import { Scene } from './scene';
import type { WorkerInput, WorkerOutput } from './types';

const workerScope = self as unknown as {
  onmessage: (event: MessageEvent<WorkerInput>) => void;
  postMessage: (message: WorkerOutput, transfer?: Transferable[]) => void;
};
let scene: Scene;
const surface = new OffscreenCanvas(1, 1);
const ctx = surface.getContext('2d', { alpha: false, willReadFrequently: true })!;

workerScope.onmessage = ({ data }) => {
  try {
    if (data.type === 'init') {
      scene = new Scene(data.world);
      workerScope.postMessage({ type: 'ready' });
      return;
    }
    const request = data.request;
    surface.width = Math.round((request.camera.width + request.padding * 2) * request.dpr);
    surface.height = Math.round((request.camera.height + request.padding * 2) * request.dpr);
    scene.render(ctx, request);
    const bitmap = surface.transferToImageBitmap();
    workerScope.postMessage({ type: 'frame', bitmap, request }, [bitmap]);
  } catch (error) {
    workerScope.postMessage({ type: 'error', message: String(error) });
  }
};
