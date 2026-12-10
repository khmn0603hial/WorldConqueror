import { courseSegments } from './course-segments';
import { seaCourse } from '../engine/sea-regions';
import { activePort } from '../engine/resource-routes';
import type { UiContext } from '../ui/context';
import type { WorldMap } from './world-map';
import type { CameraFrame } from './types';
import { MAP_WIDTH } from '../utils/mapWrap';
import { mapDetail } from './map-detail';
import { RESOURCE_VISUALS } from '../data/resources';
import { effectiveTradeDeals, provinceProduction, resourceOutputMultiplier } from '../engine/resources';
export class ResourceOverlay {
  readonly canvas = document.createElement('canvas');
  private key = '';
  private hits: { id: string; x: number; y: number }[] = [];
  constructor(
    private ctx: UiContext,
    private map: WorldMap,
  ) {
    this.canvas.id = 'resource-map';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.querySelector('#construction-map')!.after(this.canvas);
    const draw = map.onViewport,
      hit = map.markerHit;
    map.onViewport = (camera) => {
      draw(camera);
      this.draw(camera);
    };
    map.markerHit = (x, y) => {
      const marker = this.hits.find((p) => Math.hypot(x - p.x, y - p.y) < 10);
      if (!marker) return hit(x, y);
      const province = ctx.index.provinces.get(marker.id)!;
      return { province, state: ctx.index.states.get(province.stateId)!, cityId: province.cityId };
    };
    ctx.construction.subscribe(() => this.invalidate());
  }
  invalidate() {
    this.key = '';
    this.map.requestDraw();
  }
  private draw(camera: CameraFrame) {
    const { ui, construction, world } = this.ctx;
    this.canvas.hidden = !construction.nationId;
    if (this.canvas.hidden) {
      this.hits = [];
      return;
    }
    const key = JSON.stringify([
      camera,
      ui.resourceMap,
      construction.placement,
      ui.resourceType,
      construction.state.tick,
      construction.state.nextId,
    ]);
    if (key === this.key) return;
    this.key = key;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(camera.width * dpr);
    this.canvas.height = Math.round(camera.height * dpr);
    const g = this.canvas.getContext('2d')!;
    g.scale(dpr, dpr);
    this.hits = [];
    const cells = new Set<string>(),
      zoom = camera.k / camera.baseScale;
    const detail = mapDetail(zoom);
    const smelting = construction.placement === 'HEAVY_SMELTER';
    const showResources = ui.resourceMap || smelting;
    const type = smelting ? 'STEEL' : ui.resourceType;
    const visual = RESOURCE_VISUALS[type],
      game = construction.resourceGame;
    const outputs = new Map(
      world.countries.map((country) => [country.id, resourceOutputMultiplier(game, country.id)]),
    );
    for (const province of world.provinces) {
      const port = detail >= 2 && (construction.state.provinces[province.id]?.works.NAVAL_PORT ?? 0) > 0;
      const resource = game.provinces[province.id];
      const amount =
        showResources && detail >= 2 && resource
          ? smelting
            ? resource.base.STEEL
            : provinceProduction(resource, game, type) * (outputs.get(resource.controllerId) ?? 1)
          : 0;
      if (!port && !amount) continue;
      for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
        const x = (province.center[0] + 180 + offset) * camera.k + camera.tx;
        const y = (90 - province.center[1]) * camera.k + camera.ty;
        if (x < -30 || y < -20 || x > camera.width + 30 || y > camera.height + 20) continue;
        if (port) {
          const r = 9;
          g.fillStyle = '#142f3b';
          g.strokeStyle = '#e6d2a4';
          g.lineWidth = 1.3;
          g.beginPath();
          g.arc(x + 12, y - 12, r, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = '#f2e1b7';
          g.font = `bold ${r * 1.7}px sans-serif`;
          g.textAlign = 'center';
          g.fillText('⚓', x + 12, y - 12 + r * 0.55);
          this.hits.push({ id: province.id, x: x + 12, y: y - 12 });
        }
        if (!amount) continue;
        const cell = `${Math.floor(x / 38)}:${Math.floor(y / 24)}`;
        if (zoom < 10 && cells.has(cell)) continue;
        cells.add(cell);
        g.font = 'bold 11px sans-serif';
        g.textAlign = 'center';
        const label = `${visual.symbol} ${amount.toFixed(type === 'RATIONS' ? 1 : 0)}`,
          width = g.measureText(label).width + 8;
        g.fillStyle = '#16251fee';
        g.fillRect(x - width / 2, y - 8, width, 17);
        g.fillStyle = visual.color;
        g.fillText(label, x, y + 4);
      }
    }
    if (!ui.resourceMap) return;
    g.lineWidth = 1.7;
    g.setLineDash([6, 5]);
    for (const deal of effectiveTradeDeals(construction.resourceGame)) {
      if (deal.importerId !== construction.nationId || deal.resourceType !== type) continue;
      const point = (nation: string) => {
        if (deal.routeType === 'SEA') {
          const port = activePort(game, nation);
          return port ? this.ctx.index.provinces.get(port.id)?.center : undefined;
        }
        return this.ctx.index.countries.get(nation)?.capital;
      };
      const origin = point(deal.exporterId),
        target = point(deal.importerId);
      if (!origin || !target) continue;
      const points = deal.routeType === 'SEA' ? seaCourse(origin, target) : [origin, target];
      g.strokeStyle = deal.efficiency > 0 ? '#d6bd76' : '#bf624d';
      for (const { x, y, endX: ex, endY: ey, last } of courseSegments(points, camera)) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(ex, ey);
        g.stroke();
        if (!last) continue;
        const angle = Math.atan2(ey - y, ex - x);
        g.beginPath();
        g.moveTo(ex - Math.cos(angle - 0.5) * 9, ey - Math.sin(angle - 0.5) * 9);
        g.lineTo(ex, ey);
        g.lineTo(ex - Math.cos(angle + 0.5) * 9, ey - Math.sin(angle + 0.5) * 9);
        g.stroke();
      }
    }
    g.setLineDash([]);
  }
}
