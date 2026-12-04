import type { World } from '../types';
import type { CameraFrame, MapView, RenderRequest, WorkerOutput } from './types';
import { TileLayer, TILE_SIZE, TILE_PADDING, scaleFor, viewKey } from './tile-layer';
export { viewKey } from './tile-layer';

type TileJob = { layer: TileLayer; x: number; y: number; key: string; request: RenderRequest };

/** CPU rasterization in the worker; bounded small bitmap uploads and compositor-only pan. */
export class MapSurface {
  readonly canvas = document.createElement('div');
  private worker: Worker | null = null;
  private ready = false;
  private busy: TileJob | null = null;
  private queue: TileJob[] = [];
  private active: TileLayer | null = null;
  private previous: TileLayer | null = null;
  private camera: CameraFrame | null = null;
  private view: MapView | null = null;
  private serial = 0;
  private fallback: import('./scene').Scene | null = null;
  onFrame = () => {};

  constructor(
    private world: World,
    target: HTMLCanvasElement,
  ) {
    this.canvas.className = 'map-surface';
    this.canvas.setAttribute('aria-hidden', 'true');
    target.before(this.canvas);
    if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') {
      void this.startFallback();
      return;
    }
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<WorkerOutput>) => this.receive(event.data);
    this.worker.onerror = (event) => {
      event.preventDefault();
      void this.startFallback();
    };
    this.worker.postMessage({ type: 'init', world });
    this.canvas.dataset.renderer = 'worker';
  }
  request(camera: CameraFrame, view: MapView) {
    this.view = { ...view };
    this.camera = camera;
    const scale = scaleFor(camera),
      key = `${scale}:${camera.baseScale}:${viewKey(view)}`;
    if (this.active?.key !== key) {
      if (this.active && this.active.tiles.size > 0) {
        this.previous?.dispose();
        this.previous = this.active;
      } else this.active?.dispose();
      this.active = new TileLayer(key, scale, this.view);
      this.canvas.append(this.active.element);
    }
    this.move(camera);
  }
  needsFrame(_camera: CameraFrame, view: MapView) {
    return !this.view || viewKey(this.view) !== viewKey(view);
  }
  move(camera: CameraFrame) {
    this.camera = camera;
    if (!this.active || !this.view) return;
    if (this.active.scale !== scaleFor(camera)) {
      this.request(camera, this.view);
      return;
    }
    this.active.move(camera);
    this.previous?.move(camera);
    const layer = this.active,
      range = layer.range(camera, 1);
    const keep = new Set(range.map((tile) => tile.key));
    layer.trim(keep);
    this.queue = range
      .filter(
        (tile) =>
          !layer.tiles.has(tile.key) && !(this.busy?.layer === layer && this.busy.key === tile.key),
      )
      .map((tile) => ({
        ...tile,
        layer,
        request: {
          id: ++this.serial,
          camera: {
            width: TILE_SIZE,
            height: TILE_SIZE,
            k: layer.scale,
            tx: -tile.x * TILE_SIZE,
            ty: -tile.y * TILE_SIZE,
            baseScale: camera.baseScale,
          },
          view: layer.view,
          padding: TILE_PADDING,
          dpr: 1,
        },
      }));
    const covered = layer.range(camera).every((tile) => layer.tiles.has(tile.key));
    this.canvas.dataset.ready = String(covered);
    if (covered) {
      this.previous?.dispose();
      this.previous = null;
    }
    this.dispatch();
  }
  private receive(message: WorkerOutput) {
    if (message.type === 'ready') {
      this.ready = true;
      this.dispatch();
      return;
    }
    if (message.type === 'error') {
      void this.startFallback();
      return;
    }
    const job = this.busy;
    this.busy = null;
    if (job && (job.layer === this.active || job.layer === this.previous)) {
      job.layer.present(message.bitmap, message.request, job.x, job.y);
      this.canvas.dataset.frame = String(message.request.id);
      if (this.camera) this.move(this.camera);
      this.onFrame();
    } else message.bitmap.close();
    this.dispatch();
  }
  private dispatch() {
    if (!this.ready || this.busy || !this.queue.length) return;
    const job = this.queue.shift()!;
    this.busy = job;
    if (this.worker) this.worker.postMessage({ type: 'render', request: job.request });
    else
      window.setTimeout(() => {
        const request = job.request,
          canvas = document.createElement('canvas');
        canvas.width = canvas.height = TILE_SIZE + TILE_PADDING * 2;
        this.fallback!.render(canvas.getContext('2d', { alpha: false })!, request);
        void createImageBitmap(canvas).then((bitmap) =>
          this.receive({ type: 'frame', bitmap, request }),
        );
      }, 20);
  }
  private async startFallback() {
    if (this.canvas.dataset.renderer === 'fallback') return;
    this.canvas.dataset.renderer = 'fallback';
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    const { Scene } = await import('./scene');
    this.fallback = new Scene(this.world);
    this.busy = null;
    this.ready = true;
    if (this.camera) this.move(this.camera);
  }
  dispose() {
    this.worker?.terminate();
    this.active?.dispose();
    this.previous?.dispose();
    this.canvas.remove();
  }
}
