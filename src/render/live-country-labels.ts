import { historicalCountryName, germanRenamed } from '../engine/german-focus-bonuses';
import { subjectName } from '../data/subjects';
import { controlledCountryLabels } from './controlled-country-labels';
import type { Coordinate } from '../types';
import type { CameraFrame } from './types';
import type { UiContext } from '../ui/context';
import { layoutCountryLabels, paintCountryLabels, type CountryLabel } from './country-labels.ts';
import { MAP_WIDTH } from '../utils/mapWrap.ts';

export class LiveCountryLabels {
  private canvas = document.createElement('canvas');
  private previous = '';
  private ownerKey: string | undefined;
  private base: CountryLabel[];
  private layout: CountryLabel[] = [];
  constructor(private ctx: UiContext) {
    this.canvas.className = 'country-label-layer';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.querySelector('#construction-map')!.after(this.canvas);
    this.base = layoutCountryLabels(ctx.world);
  }
  draw(f: CameraFrame) {
    const zoom = f.k / f.baseScale;
    this.canvas.hidden = !this.ctx.ui.labels || zoom >= 16;
    if (this.canvas.hidden) return;
    const army = this.ctx.construction.state.army;
    const control = army?.control ?? {},
      ownerKey = JSON.stringify([control, army?.subjects, germanRenamed(this.ctx.construction.state)]);
    const key = JSON.stringify([ownerKey, f]);
    if (key === this.previous) return;
    this.previous = key;
    if (ownerKey !== this.ownerKey) {
      this.ownerKey = ownerKey;
      this.layout = controlledCountryLabels(this.ctx.world, this.base, control).map((label) => ({
        ...label,
        name: subjectName(
          label.nation,
          (id) =>
            historicalCountryName(
              this.ctx.construction.state,
              id,
              this.ctx.index.countries.get(id)?.name ?? id,
            ),
          army,
        ),
      }));
    }
    const ratio = Math.min(1.5, devicePixelRatio || 1);
    this.canvas.width = Math.round(f.width * ratio);
    this.canvas.height = Math.round(f.height * ratio);
    const ctx = this.canvas.getContext('2d')!;
    ctx.scale(ratio, ratio);
    const project = (point: Coordinate): Coordinate => {
      const x = (point[0] + 180) * f.k + f.tx,
        period = f.k * MAP_WIDTH;
      return [x + Math.round((f.width / 2 - x) / period) * period, (90 - point[1]) * f.k + f.ty];
    };
    paintCountryLabels(ctx, this.layout, project, f.width, f.height, f.k, zoom);
  }
}
