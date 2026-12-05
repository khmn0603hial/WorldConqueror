import { isCityVisible } from './city-visibility';
import { normalizeX } from '../utils/mapWrap';
import type { Province, State, World } from '../types';
import type { Camera } from './camera';
import { pathOf } from './geometry';

export interface Pick {
  state: State;
  province: Province | null;
  cityId: string | null;
}
export class MapPicker {
  readonly states: Map<string, State>;
  readonly provinces: Map<string, Province>;
  private grid = new Map<string, State[]>();
  private statePaths = new Map<string, Path2D>();
  private provincePaths = new Map<string, Path2D>();

  constructor(private world: World) {
    this.states = new Map(world.states.map((s) => [s.id, s]));
    this.provinces = new Map(world.provinces.map((p) => [p.id, p]));
    for (const state of world.states) {
      const b = state.bounds;
      for (let x = Math.floor(b[0] / 10); x <= Math.floor(b[2] / 10); x++) {
        for (let y = Math.floor(b[1] / 10); y <= Math.floor(b[3] / 10); y++) {
          const key = `${x},${y}`;
          const bucket = this.grid.get(key) ?? [];
          bucket.push(state);
          this.grid.set(key, bucket);
        }
      }
    }
  }
  statePath(id: string) {
    if (!this.statePaths.has(id)) this.statePaths.set(id, pathOf(this.states.get(id)!.geometry));
    return this.statePaths.get(id)!;
  }
  provincePath(id: string) {
    if (!this.provincePaths.has(id))
      this.provincePaths.set(id, pathOf(this.provinces.get(id)!.geometry));
    return this.provincePaths.get(id)!;
  }
  hit(
    x: number,
    y: number,
    camera: Camera,
    ctx: CanvasRenderingContext2D,
    cities: boolean,
  ): Pick | null {
    if (cities) {
      let nearest = null,
        distance = 9;
      for (const city of this.world.cities) {
        if (!isCityVisible(city, camera.k / camera.baseScale)) continue;
        const [cx, cy] = camera.screenPoint(city.mapCoordinate);
        const d = Math.hypot(cx - x, cy - y);
        if (d < distance) {
          nearest = city;
          distance = d;
        }
      }
      if (nearest)
        return {
          state: this.states.get(nearest.stateId)!,
          province: this.provinces.get(nearest.provinceId)!,
          cityId: nearest.id,
        };
    }
    const px = normalizeX((x - camera.tx) / camera.k),
      py = (y - camera.ty) / camera.k;
    const lng = px - 180,
      lat = 90 - py;
    const candidates = this.grid.get(`${Math.floor(lng / 10)},${Math.floor(lat / 10)}`) ?? [];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    try {
      for (let i = candidates.length - 1; i >= 0; i--) {
        const state = candidates[i],
          b = state.bounds;
        if (lng < b[0] || lng > b[2] || lat < b[1] || lat > b[3]) continue;
        if (!ctx.isPointInPath(this.statePath(state.id), px, py, 'evenodd')) continue;
        const id = state.provinceIds.find((id) =>
          ctx.isPointInPath(this.provincePath(id), px, py, 'evenodd'),
        );
        const province = id ? this.provinces.get(id)! : null;
        return { state, province, cityId: province?.cityId ?? null };
      }
      return null;
    } finally {
      ctx.restore();
    }
  }
}
