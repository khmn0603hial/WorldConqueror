import { syncPoliticalMap } from './political-map';
import { LiveCountryLabels } from './live-country-labels';
import { drawSupplyMap } from './supply-overlay';
import { drawRadarCoverage } from './radar-coverage';
import { drawCharacterMarkers } from './character-markers';
import { drawPlanning } from './planning-overlay';
import type { ConstructionJob } from '../types/construction';
import { supplyPosition, drawSupply, type Marker } from './supply-marker';
import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import type { WorldMap } from './world-map';
import { provinceState } from '../engine/construction/state';
import { hardCap } from '../engine/construction/rules';
import { mapDetail, showSupplyHubs } from './map-detail';
import { getScienceModifiers } from '../engine/science-tech';
import { BUILDING_VISUALS } from '../ui/building-visuals';
import { MAP_WIDTH } from '../utils/mapWrap';

/** An independent lightweight overlay; construction changes never invalidate geography tiles. */
export class ConstructionOverlay {
  readonly canvas = document.createElement('canvas');
  private readonly supplyLabels = document.createElement('canvas');
  private camera: CameraFrame | null = null;
  private hits: { id: string; x: number; y: number; radius: number }[] = [];
  private cacheKey = '';
  private hovered: string | null = null;
  constructor(
    private context: UiContext,
    private map: WorldMap,
  ) {
    this.canvas.id = 'construction-map';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.querySelector('#world-map')!.after(this.canvas);
    this.supplyLabels.className = 'supply-labels';
    this.supplyLabels.setAttribute('aria-hidden', 'true');
    this.supplyLabels.hidden = true;
    this.canvas.after(this.supplyLabels);
    const syncTerritory = () => syncPoliticalMap(context, map);
    syncTerritory();
    const labels = new LiveCountryLabels(context);
    map.onViewport = (camera) => {
      this.camera = camera;
      this.draw();
      labels.draw(camera);
    };
    map.markerHit = (x, y) => {
      let best: (typeof this.hits)[number] | null = null,
        distance = Infinity;
      for (const hit of this.hits) {
        const d = Math.hypot(x - hit.x, y - hit.y);
        if (d <= hit.radius + 3 && d < distance) {
          best = hit;
          distance = d;
        }
      }
      if (!best) return null;
      const province = context.index.provinces.get(best.id)!;
      return { province, state: context.index.states.get(province.stateId)!, cityId: province.cityId };
    };
    context.construction.subscribe(() => {
      syncTerritory();
      this.invalidate();
    });
  }
  hover(id: string | null) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.invalidate();
  }
  invalidate() {
    this.cacheKey = '';
    this.map.requestDraw();
  }
  private draw() {
    const { ui, construction, world } = this.context,
      camera = this.camera;
    const hasHubs = Object.values(construction.state.provinces).some((p) =>
      p.factorySlots.some((f) => f.type === 'SUPPLY_DEPOT'),
    );
    this.supplyLabels.hidden = !ui.supplyMap || !construction.nationId;
    this.canvas.hidden =
      !construction.nationId ||
      (!ui.supplyMap &&
        !ui.railStops &&
        !ui.peacePreview &&
        !ui.armyPlacement &&
        !Object.keys(construction.state.army?.control ?? {}).length &&
        !ui.constructionMap &&
        !hasHubs &&
        !ui.civicMap &&
        ui.tab !== 'characters');
    if (this.canvas.hidden || !camera) {
      this.hits = [];
      return;
    }
    const key = JSON.stringify([
      camera,
      construction.state.nextId,
      ui.constructionMap,
      ui.armyPlacement,
      ui.supplyMap,
      ui.cities,
      ui.labels,
      ui.railStops,
      ui.railShift,
      ui.supplyMap ? construction.state.tick : 0,
      ui.peacePreview,
      construction.state.army?.control,
      ui.provinceId,
      ui.constructionMap ? construction.state.research?.[construction.nationId!]?.completed : undefined,
      construction.nationId,
      this.hovered,
      construction.placement,
      ui.civicMap,
      ui.tab,
      ui.personPlacement,
      ui.tab === 'characters'
        ? construction.state.politics?.[construction.nationId!]?.appointments
        : undefined,
    ]);
    if (this.cacheKey === key) return;
    this.cacheKey = key;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(camera.width * dpr);
    this.canvas.height = Math.round(camera.height * dpr);
    const ctx = this.canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    this.canvas.classList.toggle('character-overlay', ui.tab === 'characters' && !ui.supplyMap);
    if (ui.tab === 'characters' && !ui.supplyMap) {
      this.hits = [];
      drawCharacterMarkers(ctx, camera, this.context);
      return;
    }
    let supplyLabels: CanvasRenderingContext2D | undefined;
    if (!this.supplyLabels.hidden) {
      this.supplyLabels.width = this.canvas.width;
      this.supplyLabels.height = this.canvas.height;
      supplyLabels = this.supplyLabels.getContext('2d')!;
      supplyLabels.scale(dpr, dpr);
    }
    drawPlanning(ctx, camera, this.context);
    drawSupplyMap(ctx, camera, this.context, supplyLabels);
    drawRadarCoverage(ctx, camera, this.context);
    const zoom = camera.k / camera.baseScale;
    const detail = mapDetail(zoom);
    const showHubs = showSupplyHubs(zoom);
    if (detail < 2) {
      this.hits = [];
      this.canvas.dataset.hubs = '[]';
      this.canvas.dataset.markers = '0';
      return;
    }
    const jobsByProvince = new Map<string, ConstructionJob[]>();
    for (const job of construction.state.queue) {
      const list = jobsByProvince.get(job.provinceId) ?? [];
      list.push(job);
      jobsByProvince.set(job.provinceId, list);
    }
    const queued = new Set(
      construction.state.queue
        .filter((j) => j.operation !== 'demolish' && j.operation !== 'rail')
        .map((job) => job.provinceId),
    );
    this.hits = [];
    const demolitions = new Set(
      construction.state.queue.filter((j) => j.operation === 'demolish').map((j) => j.provinceId),
    );
    const hubs: { origin: Marker; pending: boolean }[] = [];
    for (const province of world.provinces) {
      if (
        (construction.state.army?.annexed?.[province.id] ?? province.ownerId) !== construction.nationId
      )
        continue;
      const profile = construction.context.profiles.get(province.id)!;
      const state = provinceState(construction.state, construction.context, province.id);
      const provinceJobs = jobsByProvince.get(province.id) ?? [];
      const hubCount = state.factorySlots.filter((f) => f.type === 'SUPPLY_DEPOT').length;
      const max = Math.max(
          1,
          hardCap(
            profile.urbanTier,
            getScienceModifiers(construction.state, construction.nationId!).maxSlotsBonus,
          ) -
            hubCount -
            construction.state.queue.filter(
              (j) =>
                j.provinceId === province.id &&
                j.buildingType === 'SUPPLY_DEPOT' &&
                j.operation !== 'demolish' &&
                j.operation !== 'rail',
            ).length,
        ),
        factories = state.factorySlots.filter((f) => f.type !== 'SUPPLY_DEPOT');
      const hubPending = provinceJobs.some(
        (j) => j.buildingType === 'SUPPLY_DEPOT' && j.operation !== 'demolish' && j.operation !== 'rail',
      );
      const span = Math.min(
        province.bounds[2] - province.bounds[0],
        province.bounds[3] - province.bounds[1],
      );
      const radius =
        this.hovered === province.id ? 22 : Math.max(4, Math.min(15, span * camera.k * 0.25));
      for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
        const x = (province.center[0] + 180 + offset) * camera.k + camera.tx;
        const y = (90 - province.center[1]) * camera.k + camera.ty;
        if (x < -radius || y < -radius || x > camera.width + radius || y > camera.height + radius)
          continue;
        const origin = { id: province.id, x, y, radius: ui.constructionMap ? radius : 0 };
        if (showHubs && !ui.supplyMap && (hubCount || (ui.constructionMap && hubPending)))
          hubs.push({ origin, pending: hubCount === 0 });
        if (
          !ui.constructionMap ||
          (!factories.length &&
            !queued.has(province.id) &&
            !Object.values(state.works).some(Boolean) &&
            state.infrastructure <=
              (profile.initialInfrastructure ??
                (profile.urbanTier === 'METROPOLIS' ? 3 : profile.urbanTier === 'TOWN' ? 2 : 1)))
        )
          continue;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#25352bee';
        ctx.fill();
        let angle = -Math.PI / 2;
        for (const factory of factories) {
          const end = angle + (Math.PI * 2) / max;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.arc(x, y, radius, angle, end);
          ctx.closePath();
          ctx.fillStyle = BUILDING_VISUALS[factory.type].color;
          ctx.fill();
          angle = end;
        }
        const pending = provinceJobs.filter(
          (j) =>
            j.provinceId === province.id &&
            j.operation !== 'demolish' &&
            j.operation !== 'rail' &&
            [
              'CIVILIAN_COMPLEX',
              'MILITARY_ARSENAL',
              'HEAVY_SMELTER',
              'SYNTHETIC_PLANT',
              'POWER_STATION',
            ].includes(j.buildingType),
        ).length;
        if (pending) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.arc(x, y, radius, angle, Math.min(angle + (pending / max) * Math.PI * 2, Math.PI * 1.5));
          ctx.closePath();
          ctx.fillStyle = '#eb8d32';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#cfcb9f';
        ctx.lineWidth = 1;
        ctx.stroke();
        if (radius >= 10) {
          ctx.font = `bold ${radius > 18 ? 13 : 10}px monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#15251c';
          ctx.strokeText(`${factories.length}/${max}`, x, y);
          ctx.fillStyle = '#fff7da';
          ctx.fillText(`${factories.length}/${max}`, x, y);
        }
        if (queued.has(province.id)) {
          ctx.beginPath();
          ctx.arc(x + radius * 0.8, y - radius * 0.8, 4, 0, Math.PI * 2);
          ctx.fillStyle = '#eb8d32';
          ctx.fill();
          ctx.strokeStyle = '#25342c';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (demolitions.has(province.id)) {
          ctx.fillStyle = '#ba624a';
          ctx.font = 'bold 12px monospace';
          ctx.fillText('×', x - radius, y - radius);
        }
        this.hits.push({ id: province.id, x, y, radius });
      }
    }
    const positions = [];
    for (const hub of hubs) {
      const at = supplyPosition(hub.origin, this.hits, camera.width, camera.height);
      if (!at) continue;
      drawSupply(ctx, hub.origin, at, hub.pending, ui.constructionMap);
      this.hits.push({ id: hub.origin.id, ...at, radius: ui.constructionMap ? 8 : 12 });
      positions.push({ id: hub.origin.id, ...at, pending: hub.pending });
    }
    this.canvas.dataset.hubs = JSON.stringify(positions);
    this.canvas.dataset.markers = String(this.hits.length);
  }
}
