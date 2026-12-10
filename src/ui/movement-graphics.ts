import { seaCourse } from '../engine/sea-regions';
import { canObserveDivision } from '../engine/division-intelligence';
import { sameFaction } from '../engine/factions';
import type { AtlasApp } from '../app';
import type { Corps } from '../types/army';
import { travelTicks, isSeaLeg } from '../engine/manual-movement';
function point(app: AtlasApp, canvas: HTMLCanvasElement, id: string) {
  const p = app.ctx.index.provinces.get(id);
  if (!p) return;
  const [x, y] = app.map.screenPoint(p.center);
  return [x + canvas.offsetLeft, y + canvas.offsetTop];
}
export function bubblePlacement(
  app: AtlasApp,
  canvas: HTMLCanvasElement,
  id: string,
  attackers: Corps[],
) {
  const [x, y] = point(app, canvas, id)!;
  const origin = attackers[0] && point(app, canvas, attackers[0].location);
  const dx = origin ? app.map.wrappedScreenDelta(x, origin[0]) : 0,
    dy = origin ? origin[1] - y : 0;
  return `left:${x + dx * 0.45}px;top:${y + dy * 0.45}px;--tail:${Math.atan2(-dy, -dx)}rad`;
}
export function movementGraphics(app: AtlasApp, canvas: HTMLCanvasElement) {
  const store = app.ctx.construction,
    army = store.state.army;
  if (!army) return '';
  const output: string[] = [],
    painted = new Set<string>();
  const left = canvas.offsetLeft,
    top = canvas.offsetTop;
  const right = left + canvas.clientWidth,
    bottom = top + canvas.clientHeight;
  const points = new Map<string, [number, number]>();
  const project = (id: string) => {
    const known = points.get(id);
    if (known) return known;
    const province = app.ctx.index.provinces.get(id);
    if (!province) return;
    const [x, y] = app.map.screenPoint(province.center);
    const result: [number, number] = [x + left, y + top];
    points.set(id, result);
    return result;
  };
  for (const u of army.corps) {
    const retreat = u.retreat && store.state.tick - u.retreat.tick < 2;
    if (
      u.nation !== store.nationId &&
      (!retreat ||
        !store.nationId ||
        !canObserveDivision(store.state, store.context, store.nationId, u) ||
        !canObserveDivision(store.state, store.context, store.nationId, u, u.retreat!.from))
    )
      continue;
    const path = retreat ? [u.location] : (u.march?.path ?? (u.target ? [u.target] : []));
    let from = retreat ? u.retreat!.from : u.location;
    for (let i = 0; i < path.length; i++) {
      const to = path[i];
      const sailing = isSeaLeg(store.context, from, to);
      const holder = army.control[to] ?? store.context.profiles.get(to)?.ownerId;
      const color = retreat
        ? '#9dabb2'
        : sailing
          ? '#46a5ec'
          : holder === u.nation
            ? '#f9cd55'
            : store.state.resources?.nations[u.nation]?.transitAllies.includes(holder ?? '') ||
                (holder && sameFaction(store.state, u.nation, holder))
              ? '#61c882'
              : '#e65f51';
      const fraction = retreat
        ? 1
        : i === 0
          ? u.march
            ? u.march.elapsed / travelTicks(store.context, u, from, to)
            : 1
          : 0;
      const key = [from, to, color, fraction].join('/');
      const origin = from;
      from = to;
      if (painted.has(key)) continue;
      painted.add(key);
      const a = project(origin),
        b = project(to);
      if (!a || !b) break;
      const dx = app.map.wrappedScreenDelta(a[0], b[0]),
        dy = b[1] - a[1];
      const endX = a[0] + dx;
      if (
        !sailing &&
        (Math.max(a[0], endX) < left - 16 ||
          Math.min(a[0], endX) > right + 16 ||
          Math.max(a[1], b[1]) < top - 16 ||
          Math.min(a[1], b[1]) > bottom + 16)
      )
        continue;
      const start = store.context.profiles.get(origin)?.center;
      const end = store.context.profiles.get(to)?.center;
      if (sailing && start && end && !retreat) {
        let x = a[0];
        const d = seaCourse(start, end)
          .map((p, index) => {
            const screen = app.map.screenPoint(p);
            x += app.map.wrappedScreenDelta(x, screen[0] + left);
            return `${index ? 'L' : 'M'}${x} ${screen[1] + top}`;
          })
          .join(' ');
        output.push(
          `<path d="${d}" fill="none" stroke="#cedee4" stroke-width="5"/><path d="${d}" fill="none" stroke="${color}" stroke-width="5" pathLength="1" stroke-dasharray="${Math.min(1, fraction)} 1"/>`,
        );
        continue;
      }
      const len = Math.hypot(dx, dy);
      if (len < 4) continue;
      const head = Math.min(14, len * 0.35),
        w = Math.min(4, len * 0.13);
      const d = `M0,${-w}H${len - head}V${-2 * w}L${len},0 L${len - head},${2 * w}V${w}H0Z`,
        clip = 'march-arrow-' + output.length;
      output.push(
        `<g transform="translate(${a[0]} ${a[1]}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})"><clipPath id="${clip}"><rect x="0" y="-10" width="${len * Math.min(1, fraction)}" height="20"/></clipPath><path d="${d}" fill="#eee9d8" stroke="#252d31" stroke-width="2"/><path d="${d}" fill="${color}" clip-path="url(#${clip})"/></g>`,
      );
    }
  }
  return output.length ? `<svg class="march-orders" aria-hidden="true">${output.join('')}</svg>` : '';
}
