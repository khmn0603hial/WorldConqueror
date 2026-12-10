import { drawSeaRegions } from './sea-regions';
import { colonialSubjectIds } from '../engine/colonial-subjects';
import { drawWorldChunks } from './world-chunk';
import type { Coordinate } from '../types';
import type { MapView, RenderRequest } from './types';
import { project } from './types';
import { SceneData } from './scene-data';
import { drawTerrain, drawTerrainLabels } from './terrain';
import { drawLabels, drawCities } from './labels';

export class Scene extends SceneData {
  ctx!: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  view!: MapView;
  width = 1;
  height = 1;
  k = 1;
  tx = 0;
  ty = 0;
  baseScale = 1;
  dpr = 1;
  render(ctx: Scene['ctx'], request: RenderRequest) {
    this.ctx = ctx;
    this.view = request.view;
    this.dpr = request.dpr;
    Object.assign(this, request.camera);
    this.width += request.padding * 2;
    this.height += request.padding * 2;
    this.tx += request.padding;
    this.ty += request.padding;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#22383d';
    ctx.fillRect(0, 0, this.width, this.height);
    drawWorldChunks(this, () => this.drawBase());
  }
  screenPoint(point: Coordinate): Coordinate {
    const [x, y] = project(point);
    return [x * this.k + this.tx, y * this.k + this.ty];
  }
  visible(bounds: number[]) {
    const [x0, y0] = this.screenPoint([bounds[0], bounds[3]]);
    const [x1, y1] = this.screenPoint([bounds[2], bounds[1]]);
    return x1 >= 0 && y1 >= 0 && x0 <= this.width && y0 <= this.height;
  }
  private drawBase() {
    const ctx = this.ctx,
      dpr = this.dpr,
      zoom = this.k / this.baseScale;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#182c31';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.fillStyle = '#22383d';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.translate(this.tx, this.ty);
    ctx.scale(this.k, this.k);
    // A subtle graticule keeps the screen readable when zoomed far out.
    ctx.strokeStyle = '#8da5a112';
    ctx.lineWidth = 0.6 / this.k;
    ctx.beginPath();
    for (let x = 0; x <= 360; x += 15) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 180);
    }
    for (let y = 0; y <= 180; y += 15) {
      ctx.moveTo(0, y);
      ctx.lineTo(360, y);
    }
    ctx.stroke();
    drawSeaRegions(this);
    for (const path of this.backdrop) {
      ctx.fillStyle = '#889494';
      ctx.globalAlpha = 0.28;
      ctx.fill(path, 'evenodd');
    }
    ctx.globalAlpha = 1;
    const color = (id: string) =>
      this.view.lens === 'factions'
        ? (this.view.factionColors?.[id] ?? '#7c847f')
        : (this.view.colors?.[id] ?? this.countries.get(id)!.color);
    if (this.view.lens === 'political') {
      for (const part of this.countryParts) {
        if (!this.visible(part.bounds)) continue;
        ctx.fillStyle = color(part.id);
        ctx.fill(part.paths[zoom < 3 ? 0 : zoom < 9 ? 1 : 2], 'evenodd');
      }
    }
    for (let i = 0; i < this.world.states.length; i++) {
      const state = this.world.states[i];
      if (!this.visible(state.bounds)) continue;
      const isCore = state.coreCountryIds.includes(this.view.playerId ?? this.view.countryId);
      ctx.fillStyle =
        this.view.lens === 'cores'
          ? isCore
            ? '#c6b276'
            : '#52635f'
          : this.view.lens === 'terrain'
            ? '#8a9670'
            : color(state.ownerId);
      if (
        this.view.lens !== 'political' ||
        state.ownerId === 'KGG' ||
        colonialSubjectIds.has(state.ownerId)
      )
        ctx.fill(this.statePaths[i], 'evenodd');
      if (this.view.lens === 'states' || zoom > 2.3) {
        ctx.strokeStyle = '#17211e70';
        ctx.lineWidth = 0.7 / this.k;
        ctx.stroke(this.statePaths[i]);
      }
    }
    if (this.view.territory && this.view.lens !== 'terrain' && this.view.lens !== 'cores') {
      const occupied = new Set(this.view.occupied);
      for (const [id, holder] of Object.entries(this.view.territory)) {
        const i = this.provinceIndex.get(id);
        if (
          i === undefined ||
          (!this.countries.has(holder) && !this.view.colors?.[holder]) ||
          !this.visible(this.world.provinces[i].bounds)
        )
          continue;
        const path = this.provincePaths[i];
        ctx.fillStyle = color(holder);
        ctx.fill(path, 'evenodd');
        if (occupied.has(id)) {
          ctx.setLineDash([4 / this.k, 3 / this.k]);
          ctx.strokeStyle = '#272d29';
          ctx.lineWidth = 1 / this.k;
          ctx.stroke(path);
          ctx.setLineDash([]);
        }
      }
      if (this.view.lens === 'states' || zoom > 2.3) {
        ctx.strokeStyle = '#17211e70';
        ctx.lineWidth = 0.7 / this.k;
        for (const [i, state] of this.world.states.entries())
          if (state.provinceIds.some((id) => this.view.territory![id]) && this.visible(state.bounds))
            ctx.stroke(this.statePaths[i]);
      }
    }
    if (this.view.lens === 'cores') {
      const player = this.view.playerId ?? this.view.countryId;
      ctx.fillStyle = '#c6b276';
      for (const [id, nation] of Object.entries(this.view.focusCores ?? {})) {
        if (nation !== player) continue;
        const index = this.provinceIndex.get(id);
        if (index !== undefined && this.visible(this.world.provinces[index].bounds))
          ctx.fill(this.provincePaths[index], 'evenodd');
      }
    }
    if (this.view.lens === 'provinces' || zoom > 9) {
      ctx.strokeStyle = '#23302b75';
      ctx.lineWidth = 0.55 / this.k;
      for (let i = 0; i < this.world.provinces.length; i++) {
        if (this.visible(this.world.provinces[i].bounds)) ctx.stroke(this.provincePaths[i]);
      }
    }
    // Country borders draw after internal lines, and remain legible at world scale.
    ctx.strokeStyle = '#17251fbb';
    ctx.lineWidth = 1 / this.k;
    for (const part of this.countryParts) {
      if (!this.visible(part.bounds)) continue;
      const path = part.paths[zoom < 3 ? 0 : zoom < 9 ? 1 : 2];
      ctx.stroke(path);
      if (part.id === this.view.countryId) {
        ctx.strokeStyle = '#f0dd9b';
        ctx.lineWidth = 1.5 / this.k;
        ctx.stroke(path);
        ctx.strokeStyle = '#17251fbb';
        ctx.lineWidth = 1 / this.k;
      }
    }
    drawTerrain(this, zoom);
    ctx.restore();
    if (this.view.labels) {
      drawLabels(this, zoom);
      if (this.view.terrain) drawTerrainLabels(this, zoom);
    }
    if (this.view.cities) drawCities(this, zoom);
    // Restrained cartographic framing.
    ctx.strokeStyle = '#b9c4ad35';
    ctx.lineWidth = 1;
    const m = 16,
      n = 17;
    for (const [x, y, sx, sy] of [
      [m, m, 1, 1],
      [this.width - m, m, -1, 1],
      [m, this.height - m, 1, -1],
      [this.width - m, this.height - m, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x + n * sx, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + n * sy);
      ctx.stroke();
    }
  }
}
