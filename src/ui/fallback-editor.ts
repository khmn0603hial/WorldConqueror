import type { AtlasApp } from '../app';
import { assignFallback, fallbackSite } from '../engine/fallback-line';
import { extendTrace, provinceUnderPointer } from './front-trace';
import { corpsColor } from './corps-color';

export function crosses(points: number[][], color: string, id: number) {
  if (!points.length) return '';
  if (points.length === 1) {
    const [x, y] = points[0];
    return `<g data-fallback="${id}" transform="translate(${x} ${y})"><circle r="8" fill="#282820"/><path d="M-4 -4 4 4 M4 -4 -4 4" stroke="${color}" stroke-width="2"/></g>`;
  }
  let marks = '',
    carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      dx = points[i][0] - x,
      dy = points[i][1] - y,
      length = Math.hypot(dx, dy);
    if (!length) continue;
    let t = carry;
    for (; t <= length; t += 12) {
      const a = x + (dx * t) / length,
        b = y + (dy * t) / length;
      if (a < -12 || b < -12 || a > window.innerWidth + 12 || b > window.innerHeight + 12) continue;
      const u = (3.5 * dx) / length,
        v = (3.5 * dy) / length;
      marks += `M${a - u + v} ${b - v - u}l${2 * (u - v)} ${2 * (v + u)}M${a - u - v} ${b - v + u}l${2 * (u + v)} ${2 * (v - u)}`;
    }
    carry = t - length;
  }
  return `<g data-fallback="${id}"><polyline points="${points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="transparent" stroke-width="16"/><path d="${marks}" fill="none" stroke="#282820" stroke-width="4"/><path d="${marks}" fill="none" stroke="${color}" stroke-width="2"/></g>`;
}

export function bindFallback(
  app: AtlasApp,
  svg: SVGSVGElement,
  map: HTMLCanvasElement,
  mode: () => string,
  groupId: () => number,
  draw: () => void,
  reset: () => void,
) {
  const store = app.ctx.construction;
  let trail: string[] = [],
    pointer: number | undefined,
    allowed: string[] = [];
  const clear = () => {
    trail = [];
    pointer = undefined;
    allowed = [];
  };
  const save = (line: string[]) =>
    store.editGovernment((s) => assignFallback(s, store.context, groupId(), line), 'automatic');
  svg.addEventListener(
    'pointerdown',
    (e) => {
      if (mode() === 'delete' && (e.button === 0 || e.button === 2)) {
        const hit = document
          .elementsFromPoint(e.clientX, e.clientY)
          .some(
            (el) => el.closest('[data-fallback]')?.getAttribute('data-fallback') === String(groupId()),
          );
        if (hit) {
          e.stopImmediatePropagation();
          save([]);
          reset();
        }
        return;
      }
      if (mode() !== 'fallback' || e.button !== 2 || !store.nationId) return;
      const id = provinceUnderPointer(app, map, e);
      if (!id || !fallbackSite(store.state, store.context, store.nationId, id)) return;
      allowed = [...store.context.profiles.keys()].filter((p) =>
        fallbackSite(store.state, store.context, store.nationId!, p),
      );
      pointer = e.pointerId;
      trail = [id];
      svg.setPointerCapture(pointer);
      e.preventDefault();
      e.stopImmediatePropagation();
      draw();
    },
    true,
  );
  svg.addEventListener('pointermove', (e) => {
    if (pointer !== e.pointerId || e.buttons & 4) return;
    const id = provinceUnderPointer(app, map, e);
    if (id && allowed.includes(id) && id !== trail.at(-1)) {
      trail = extendTrace(trail, id, allowed, (p) => app.ctx.index.provinces.get(p)!.neighborIds);
      draw();
    }
  });
  function finish(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    e.stopImmediatePropagation();
    if (trail.length >= 2) save(trail);
    reset();
  }
  svg.addEventListener('pointerup', finish, true);
  function markup(hidden: (id: number) => boolean) {
    const point = (id: string) => app.map.screenPoint(app.ctx.index.provinces.get(id)!.center);
    const lines = (store.state.army?.groups ?? []).filter(
      (g) =>
        g.nation === store.nationId &&
        (g.fallback?.length || g.plan?.depthLine?.length) &&
        !hidden(g.id),
    );
    return (
      lines
        .map((g) => crosses((g.fallback ?? g.plan!.depthLine!).map(point), corpsColor(g.id), g.id))
        .join('') + crosses(trail.map(point), '#ffeba2', groupId())
    );
  }
  return { markup, clear, save };
}
