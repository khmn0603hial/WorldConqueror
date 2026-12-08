import { supplyAccess } from '../engine/railway';
import { stateIndustry } from '../engine/economy';
import { PARTY_COLORS } from '../engine/politics';
import { regionalProfile } from '../engine/regional-politics';
import { pathOf } from './geometry';
import { canConstruct } from '../engine/construction/rules';
import type { UiContext } from '../ui/context';
import type { CameraFrame } from './types';
import { MAP_WIDTH } from '../utils/mapWrap';
const paths = new WeakMap<object, Path2D>();
const patterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern[]>();
const eligibility = new WeakMap<
  object,
  {
    state: UiContext['construction']['state'];
    type: string;
    nation: string;
    values: Map<string, boolean>;
  }
>();
export function drawPlanning(g: CanvasRenderingContext2D, camera: CameraFrame, ctx: UiContext) {
  const { ui, construction: store } = ctx,
    id = store.nationId,
    type = ui.constructionMap ? store.placement : null;
  if (!id) return;
  const deploying = !!ui.armyPlacement;
  const control = store.state.army?.control ?? {};
  for (const [pid, owner] of Object.entries(control)) {
    const p = ctx.index.provinces.get(pid);
    const country = ctx.index.countries.get(owner);
    if (!p || !country) continue;
    const mask = new Path2D();
    const path = paths.get(p) ?? pathOf(p.geometry);
    paths.set(p, path);
    for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH])
      mask.addPath(path, { a: camera.k, d: camera.k, e: camera.tx + offset * camera.k, f: camera.ty });
    g.save();
    g.fillStyle = country.color;
    g.fill(mask, 'evenodd');
    if (
      !store.state.army?.annexed?.[pid] &&
      !ctx.index.states.get(p.stateId)?.coreCountryIds.includes(owner)
    ) {
      g.strokeStyle = '#272d29';
      g.setLineDash([4, 3]);
      g.stroke(mask);
    }
    g.restore();
  }
  if (ui.peacePreview) {
    const peace = ui.peacePreview,
      selected = new Set(peace.demands),
      color = ctx.index.countries.get(peace.winner)?.color ?? '#ffcf71';
    const tile = document.createElement('canvas');
    tile.width = tile.height = 9;
    const pen = tile.getContext('2d')!;
    for (const state of ctx.world.states.filter((s) => s.ownerId === peace.loser)) {
      const chosen = selected.has(state.id);
      pen.clearRect(0, 0, 9, 9);
      pen.strokeStyle = chosen ? color : '#f2d890';
      pen.lineWidth = 3;
      pen.beginPath();
      pen.moveTo(-3, 12);
      pen.lineTo(12, -3);
      pen.stroke();
      const mask = new Path2D(),
        path = paths.get(state) ?? pathOf(state.geometry);
      paths.set(state, path);
      for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH])
        mask.addPath(path, { a: camera.k, d: camera.k, e: camera.tx + offset * camera.k, f: camera.ty });
      g.fillStyle = g.createPattern(tile, 'repeat')!;
      g.fill(mask, 'evenodd');
    }
  }
  if (!type && !ui.civicMap && !deploying) return;
  if (!type && !deploying) {
    drawStateOverlay(g, camera, ctx, id);
    return;
  }
  let checks = eligibility.get(store);
  if (!checks || checks.state !== store.state || checks.type !== (type ?? '') || checks.nation !== id) {
    checks = { state: store.state, type: type ?? '', nation: id, values: new Map() };
    eligibility.set(store, checks);
  }
  let colors = patterns.get(g);
  if (!colors) {
    colors = ['#eac84d', '#458bd5'].map((color) => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 10;
      const pen = tile.getContext('2d')!;
      pen.strokeStyle = color;
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(-2, 2);
      pen.lineTo(2, -2);
      pen.moveTo(0, 10);
      pen.lineTo(10, 0);
      pen.moveTo(8, 12);
      pen.lineTo(12, 8);
      pen.stroke();
      return g.createPattern(tile, 'repeat')!;
    });
    patterns.set(g, colors);
  }
  const masks = [new Path2D(), new Path2D()];
  for (const p of ctx.world.provinces) {
    if (
      deploying
        ? (control[p.id] ?? p.ownerId) !== id
        : type === 'SUPPLY_DEPOT'
          ? !supplyAccess(store.state, store.context, id, p.id)
          : p.ownerId !== id || p.controllerId !== id
    )
      continue;
    const [left, south, right, north] = p.bounds;
    if ((90 - north) * camera.k + camera.ty > camera.height || (90 - south) * camera.k + camera.ty < 0)
      continue;
    for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const tx = camera.tx + (180 + offset) * camera.k;
      if (left * camera.k + tx > camera.width || right * camera.k + tx < 0) continue;
      let allowed = checks.values.get(p.id);
      if (allowed === undefined) {
        allowed = !type || canConstruct(store.state, store.context, id, p.id, type).ok;
        checks.values.set(p.id, allowed);
      }
      let path = paths.get(p);
      if (!path) {
        path = pathOf(p.geometry);
        paths.set(p, path);
      }
      masks[deploying || allowed ? 0 : 1].addPath(path, {
        a: camera.k,
        d: camera.k,
        e: camera.tx + offset * camera.k,
        f: camera.ty,
      });
    }
  }
  if (masks) {
    g.save();
    g.globalAlpha = 0.62;
    masks.forEach((mask, i) => {
      g.fillStyle = colors[i];
      g.fill(mask, 'evenodd');
    });
    g.restore();
  }
}

function drawStateOverlay(g: CanvasRenderingContext2D, camera: CameraFrame, ctx: UiContext, id: string) {
  const store = ctx.construction;
  const economy = ctx.ui.tab === 'economy';
  for (const state of ctx.world.states) {
    if (state.controllerId !== id) continue;
    const [left, south, right, north] = state.bounds;
    if ((90 - north) * camera.k + camera.ty > camera.height || (90 - south) * camera.k + camera.ty < 0)
      continue;
    const { popularity, risk } = regionalProfile(store.state, state);
    const total = popularity.reduce((sum, value) => sum + value, 0) || 1;
    const party = popularity.indexOf(Math.max(...popularity));
    const factories = economy ? stateIndustry(store.state, state.provinceIds) : 0;
    let path = paths.get(state);
    if (!path) {
      path = pathOf(state.geometry);
      paths.set(state, path);
    }
    for (const offset of [-MAP_WIDTH, 0, MAP_WIDTH]) {
      const tx = camera.tx + (180 + offset) * camera.k;
      if (left * camera.k + tx > camera.width || right * camera.k + tx < 0) continue;
      g.save();
      g.translate(camera.tx + offset * camera.k, camera.ty);
      g.scale(camera.k, camera.k);
      g.fillStyle = economy
        ? factories
          ? '#6a955a60'
          : '#51634735'
        : ['#a4493d40', '#52779a40', '#82744740', '#54504940'][party];
      g.strokeStyle = risk >= 40 ? '#b85c4c' : '#778f78';
      g.lineWidth = 1 / camera.k;
      g.fill(path, 'evenodd');
      g.stroke(path);
      g.restore();
      const x = state.center[0] * camera.k + tx,
        y = (90 - state.center[1]) * camera.k + camera.ty;
      if (economy) {
        g.fillStyle = risk >= 40 ? '#812f2be8' : '#203c2ee8';
        const label =
          (right - left) * camera.k >= 66 ? `⚙ ${factories} · ${Math.round(risk)}%` : String(factories);
        g.font = 'bold 10px sans-serif';
        const width = g.measureText(label).width + 8;
        g.fillRect(x - width / 2, y - 8, width, 16);
        g.textAlign = 'center';
        g.fillStyle = '#fff3d1';
        g.fillText(label, x, y + 4);
        continue;
      }
      if (!state.coreCountryIds.includes(id)) continue;
      const radius = Math.max(4, Math.min(23, Math.min(right - left, north - south) * camera.k * 0.37));
      let angle = -Math.PI / 2;
      popularity.forEach((value, i) => {
        if (!value) return;
        const end = angle + (Math.PI * 2 * value) / total;
        g.fillStyle = PARTY_COLORS[i];
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, radius, angle, end);
        g.closePath();
        g.fill();
        angle = end;
      });
      g.beginPath();
      g.arc(x, y, radius, 0, Math.PI * 2);
      g.strokeStyle = '#f3dfac';
      g.lineWidth = 1;
      g.stroke();
      if (radius < 13) continue;
      g.beginPath();
      g.arc(x, y, radius * 0.56, 0, Math.PI * 2);
      g.fillStyle = risk >= 40 ? '#812f2b' : '#203c2e';
      g.fill();
      g.font = 'bold 8px sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#fff3d1';
      g.fillText(`${Math.round(risk)}%`, x, y + 3);
    }
  }
}
