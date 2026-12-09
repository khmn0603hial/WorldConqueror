import type { CameraFrame, MapView, RenderRequest } from './types';

export const TILE_SIZE = 512;
export const TILE_PADDING = 80;
export const viewKey = (view: MapView) =>
  JSON.stringify({
    countryId: view.countryId,
    playerId: view.playerId,
    lens: view.lens,
    cities: view.cities,
    labels: view.labels,
    terrain: view.terrain,
    territory: view.territoryVersion,
  });
export const scaleFor = (camera: CameraFrame) => 2 ** Math.round(Math.log2(camera.k));

export class TileLayer {
  readonly element = document.createElement('div');
  readonly tiles = new Map<string, HTMLDivElement>();
  readonly used = new Map<string, number>();
  constructor(
    readonly key: string,
    readonly scale: number,
    readonly view: MapView,
  ) {
    this.element.className = 'map-tile-layer';
  }
  move(camera: CameraFrame) {
    const ratio = camera.k / this.scale;
    this.element.style.transform = `matrix(${ratio},0,0,${ratio},${camera.tx},${camera.ty})`;
  }
  range(camera: CameraFrame, extra = 0) {
    const ratio = camera.k / this.scale;
    const size = TILE_SIZE * ratio;
    const result: { x: number; y: number; key: string; distance: number }[] = [];
    const cx = (camera.width / 2 - camera.tx) / size,
      cy = (camera.height / 2 - camera.ty) / size;
    for (
      let x = Math.floor(-camera.tx / size) - extra;
      x <= Math.floor((camera.width - camera.tx) / size) + extra;
      x++
    ) {
      for (
        let y = Math.floor(-camera.ty / size) - extra;
        y <= Math.floor((camera.height - camera.ty) / size) + extra;
        y++
      ) {
        result.push({ x, y, key: `${x},${y}`, distance: Math.hypot(x + 0.5 - cx, y + 0.5 - cy) });
      }
    }
    return result.sort((a, b) => a.distance - b.distance);
  }
  present(bitmap: ImageBitmap, request: RenderRequest, x: number, y: number) {
    const key = `${x},${y}`;
    const tile = document.createElement('div');
    tile.className = 'map-tile';
    tile.style.transform = `translate(${x * TILE_SIZE}px,${y * TILE_SIZE}px)`;
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.style.width = canvas.style.height = `${TILE_SIZE + TILE_PADDING * 2}px`;
    canvas.style.left = canvas.style.top = `${-TILE_PADDING}px`;
    const context = canvas.getContext('bitmaprenderer');
    if (context) context.transferFromImageBitmap(bitmap);
    else {
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
      bitmap.close();
    }
    tile.append(canvas);
    this.tiles.get(key)?.remove();
    this.tiles.set(key, tile);
    this.used.set(key, request.id);
    this.element.append(tile);
  }
  trim(keep: Set<string>) {
    if (this.tiles.size <= 48) return;
    const candidates = [...this.tiles.keys()].filter((key) => !keep.has(key));
    candidates.sort((a, b) => this.used.get(a)! - this.used.get(b)!);
    while (this.tiles.size > 48 && candidates.length) {
      const key = candidates.shift()!;
      const tile = this.tiles.get(key)!;
      tile.querySelector('canvas')!.width = 1;
      tile.remove();
      this.tiles.delete(key);
      this.used.delete(key);
    }
  }
  dispose() {
    this.element.remove();
    this.tiles.forEach((tile) => (tile.querySelector('canvas')!.width = 1));
    this.tiles.clear();
  }
}
