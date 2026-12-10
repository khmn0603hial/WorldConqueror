import type { Pick } from './picker';
import type { CameraFrame } from './types';
import { MAP_WIDTH, getShortestDeltaX } from '../utils/mapWrap';
import type { Coordinate, Province, State, World } from '../types';
import { Camera } from './camera';
import { MapPicker } from './picker';
import { MapSurface, viewKey } from './surface';
import { bindMapInput } from './input';
import type { MapView } from './types';

export class WorldMap {
  private camera = new Camera();
  private picker: MapPicker;
  private surface: MapSurface;
  private ctx: CanvasRenderingContext2D;
  private resizeObserver: ResizeObserver;
  private unbind: () => void;
  private pending = false;
  private hoverId: string | null = null;
  private reportedZoom = -1;
  private overlayKey = '';
  private view: MapView = {
    countryId: 'GER',
    playerId: null,
    stateId: null,
    provinceId: null,
    lens: 'political',
    cities: true,
    labels: true,
    terrain: true,
  };
  markerHit: (x: number, y: number) => Pick | null = () => null;
  onViewport: (camera: CameraFrame) => void = () => {};
  onPick: (state: State, province: Province | null, cityId: string | null, maximum: boolean) => void =
    () => {};
  onHover: (state: State | null, province: Province | null, x: number, y: number) => void = () => {};
  onCamera: (zoom: number) => void = () => {};

  constructor(
    private canvas: HTMLCanvasElement,
    private world: World,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.picker = new MapPicker(world);
    this.surface = new MapSurface(world, canvas);
    this.surface.onFrame = () => this.requestDraw();
    this.unbind = bindMapInput(canvas, this.camera, {
      move: () => this.requestDraw(),
      settle: () => this.refresh(),
      pick: (x, y, maximum) => {
        const hit =
          this.markerHit(x, y) ?? this.picker.hit(x, y, this.camera, this.ctx, this.view.cities);
        if (hit) this.onPick(hit.state, hit.province, hit.cityId, maximum);
      },
      hover: (x, y) => {
        const hit =
          this.markerHit(x, y) ?? this.picker.hit(x, y, this.camera, this.ctx, this.view.cities);
        const id = hit?.state.id ?? null;
        if (id !== this.hoverId) {
          this.hoverId = id;
          this.requestDraw();
        }
        this.onHover(hit?.state ?? null, hit?.province ?? null, x, y);
      },
      leave: () => {
        this.hoverId = null;
        this.onHover(null, null, 0, 0);
        this.requestDraw();
      },
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
  }
  private territoryKey = '';
  setTerritory(
    territory: Record<string, string>,
    occupied: string[],
    capitals?: Record<string, string>,
    colors?: Record<string, string>,
    factionColors?: Record<string, string>,
    focusCores?: Record<string, string>,
  ) {
    const key = JSON.stringify([territory, occupied, capitals, colors, factionColors, focusCores]);
    if (key === this.territoryKey) return;
    this.territoryKey = key;
    this.update({
      ...this.view,
      territory: Object.keys(territory).length ? territory : undefined,
      occupied,
      capitals,
      colors,
      factionColors,
      focusCores,
      territoryVersion: (this.view.territoryVersion ?? 0) + 1,
    });
  }
  update(view: MapView) {
    view = { ...this.view, ...view };
    const changed = viewKey(view) !== viewKey(this.view);
    this.view = { ...view };
    if (changed) this.surface.request(this.camera.snapshot(), this.view);
    this.requestDraw();
  }
  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.camera.resize(rect.width, rect.height);
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.refresh();
  }
  private refresh() {
    this.surface.request(this.camera.snapshot(), this.view);
    this.requestDraw();
  }
  fitWorld() {
    this.camera.fitWorld();
    this.refresh();
  }
  focusPoint(coordinate: Coordinate, zoom = 10) {
    this.camera.focusPoint(coordinate, zoom);
    this.refresh();
  }
  focusState(id: string) {
    const state = this.picker.states.get(id);
    if (state) {
      this.camera.focusBounds(state.bounds);
      this.refresh();
    }
  }
  focusCountry(id: string) {
    const country = this.world.countries.find((c) => c.id === id);
    if (!country) return;
    const home = country.ownedStateIds
      .map((id) => this.picker.states.get(id)!)
      .filter((s) => s.coreCountryIds.includes(id));
    const local = home.filter(
      (s) =>
        Math.abs(getShortestDeltaX(country.capital[0], s.center[0])) < 45 &&
        Math.abs(s.center[1] - country.capital[1]) < 35,
    );
    const states = local.length ? local : home;
    if (!states.length) {
      this.focusPoint(country.capital, 5);
      return;
    }
    this.camera.focusBounds([
      Math.min(...states.map((s) => s.bounds[0])),
      Math.min(...states.map((s) => s.bounds[1])),
      Math.max(...states.map((s) => s.bounds[2])),
      Math.max(...states.map((s) => s.bounds[3])),
    ]);
    this.refresh();
  }
  zoom(factor: number, x?: number, y?: number) {
    this.camera.zoom(factor, x, y);
    this.refresh();
  }
  get zoomLevel() {
    return this.camera.k / this.camera.baseScale;
  }
  pan(dx: number, dy: number) {
    this.camera.pan(dx, dy);
    this.requestDraw();
  }
  wrappedScreenDelta(from: number, to: number) {
    return this.camera.k * getShortestDeltaX(from / this.camera.k, to / this.camera.k);
  }
  provinceAt(x: number, y: number) {
    return this.picker.hit(x, y, this.camera, this.ctx, false)?.province;
  }
  screenPoint(coordinate: Coordinate) {
    return this.camera.screenPoint(coordinate);
  }
  requestDraw() {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.draw();
    });
  }
  private draw() {
    const camera = this.camera.snapshot();
    this.canvas.dataset.camera = JSON.stringify(camera);
    this.surface.move(camera);
    this.onViewport(camera);
    if (this.surface.needsFrame(camera, this.view)) this.surface.request(camera, this.view);
    const key =
      this.hoverId || this.view.stateId || this.view.provinceId
        ? JSON.stringify([this.hoverId, this.view.stateId, this.view.provinceId, camera])
        : `empty:${camera.width}:${camera.height}`;
    if (key !== this.overlayKey) {
      this.overlayKey = key;
      const ctx = this.ctx,
        dpr = Math.min(devicePixelRatio || 1, 1.5);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(dpr * camera.k, 0, 0, dpr * camera.k, dpr * camera.tx, dpr * camera.ty);
      const highlight = (path: Path2D, fill: string, line: string, width: number) => {
        ctx.fillStyle = fill;
        ctx.fill(path, 'evenodd');
        ctx.strokeStyle = line;
        ctx.lineWidth = width / camera.k;
        ctx.stroke(path);
      };
      for (const offsetX of [-MAP_WIDTH, 0, MAP_WIDTH]) {
        ctx.save();
        ctx.translate(offsetX, 0);
        if (this.hoverId) highlight(this.picker.statePath(this.hoverId), '#fff5d820', '#f1e2b0', 1.4);
        if (this.view.stateId)
          highlight(this.picker.statePath(this.view.stateId), '#e8d17b25', '#ffe9a3', 2);
        if (this.view.provinceId)
          highlight(this.picker.provincePath(this.view.provinceId), '#fff0b450', '#fff4c9', 1.4);
        ctx.restore();
      }
    }
    const zoom = camera.k / camera.baseScale;
    if (zoom !== this.reportedZoom) {
      this.reportedZoom = zoom;
      this.onCamera(zoom);
    }
  }
  dispose() {
    this.unbind();
    this.resizeObserver.disconnect();
    this.surface.dispose();
  }
}
