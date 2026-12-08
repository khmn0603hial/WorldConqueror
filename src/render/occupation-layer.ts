import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import type { Province, State } from '../types';
import { MAP_WIDTH } from '../utils/mapWrap';
import { pathOf } from './geometry';

export class OccupationLayer {
  private readonly canvas = document.createElement('canvas');
  private readonly paths = new WeakMap<Province, Path2D>();
  private readonly statePaths = new WeakMap<State, Path2D>();
  private key = '';

  constructor(private readonly context: UiContext) {
    this.canvas.className = 'occupation-layer';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.querySelector('#map-season-tint')!.before(this.canvas);
  }

  draw(camera: CameraFrame) {
    const { construction, index } = this.context;
    const army = construction.state.army;
    const occupied = Object.entries(army?.control ?? {});
    this.canvas.hidden = !construction.nationId || occupied.length === 0;
    if (this.canvas.hidden) {
      this.key = '';
      return;
    }
    const lens = this.context.ui.lens;
    const zoom = camera.k / camera.baseScale;
    const key = JSON.stringify([camera, lens, occupied, army?.annexed]);
    if (this.key === key) return;
    this.key = key;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(camera.width * ratio);
    this.canvas.height = Math.round(camera.height * ratio);
    const g = this.canvas.getContext('2d')!;
    g.scale(ratio, ratio);
    for (const [id, owner] of occupied) {
      const province = index.provinces.get(id);
      const country = index.countries.get(owner);
      if (!province || !country) continue;
      const [west, south, east, north] = province.bounds;
      if ((90 - north) * camera.k + camera.ty > camera.height || (90 - south) * camera.k + camera.ty < 0)
        continue;
      const state = index.states.get(province.stateId);
      const border = !army?.annexed?.[id] && !state?.coreCountryIds.includes(owner);
      for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
        const tx = camera.tx + offset * camera.k;
        if ((west + 180) * camera.k + tx > camera.width || (east + 180) * camera.k + tx < 0) continue;
        const path = this.paths.get(province) ?? pathOf(province.geometry);
        this.paths.set(province, path);
        g.save();
        g.translate(tx, camera.ty);
        g.scale(camera.k, camera.k);
        g.fillStyle = country.color;
        g.globalAlpha = lens === 'terrain' ? 0.2 : 1;
        g.fill(path, 'evenodd');
        g.globalAlpha = 1;
        if (lens === 'provinces' || zoom > 9) {
          g.strokeStyle = '#23302b75';
          g.lineWidth = 0.55 / camera.k;
          g.stroke(path);
        }
        if (border) {
          g.strokeStyle = '#272d29';
          g.lineWidth = 1 / camera.k;
          g.setLineDash([4 / camera.k, 3 / camera.k]);
          g.stroke(path);
        }
        if (state && (lens === 'states' || zoom > 2.3)) {
          const admin = this.statePaths.get(state) ?? pathOf(state.geometry);
          this.statePaths.set(state, admin);
          g.clip(path, 'evenodd');
          g.setLineDash([]);
          g.strokeStyle = '#17211eb0';
          g.lineWidth = 1.5 / camera.k;
          g.stroke(admin);
        }
        g.restore();
      }
    }
  }
}
