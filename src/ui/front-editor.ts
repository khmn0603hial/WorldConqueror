import '../styles/front-editor.css';
import { frontEdges } from '../render/front-edges';
import type { AtlasApp } from '../app';
import type { FrontPlan } from '../types/army';
import { frontage, invasionRoute } from '../engine/front-plans';
import { corpsColor } from './corps-color';
import { escape } from './icons';

export function bindFrontEditor(app: AtlasApp, groupId: () => number) {
  const store = app.ctx.construction;
  const map = document.querySelector<HTMLCanvasElement>('#world-map')!;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'front-editor');
  map.after(svg);
  let mode = '',
    anchor = '',
    enemy = '',
    trail: string[] = [];
  let borders = new Map<string, string[]>();
  const group = () =>
    store.state.army?.groups?.find((g) => g.id === groupId() && g.nation === store.nationId);
  const change = (patch: { name?: string; plan?: FrontPlan }) =>
    store.editGovernment(
      (s) =>
        s.army
          ? {
              ...s,
              army: {
                ...s.army,
                groups: s.army.groups?.map((g) => (g.id === groupId() ? { ...g, ...patch } : g)),
              },
            }
          : s,
      'automatic',
    );
  const point = (id: string) => app.map.screenPoint(app.ctx.index.provinces.get(id)!.center);
  function draw() {
    const g = group(),
      plan = g?.plan,
      nodes: string[] = [];
    if (!mode && !store.state.army?.groups?.some((u) => u.nation === store.nationId && u.plan)) {
      if (svg.childNodes.length) svg.replaceChildren();
      svg.style.pointerEvents = 'none';
      return;
    }
    const path = (ids: string[], color: string, width: number, attrs = '') =>
      ids.length
        ? `<polyline points="${ids.map((id) => point(id).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" ${attrs}/>`
        : '';
    const seam = (id: string, other: string) => {
      const p = app.ctx.index.provinces.get(id)!;
      return p.neighborIds
        .filter(
          (q) => (store.state.army?.control[q] ?? store.context.profiles.get(q)?.ownerId) === other,
        )
        .flatMap((q) => frontEdges(p, app.ctx.index.provinces.get(q)!))
        .map(([a, b]) => 'M' + app.map.screenPoint(a).join(',') + 'L' + app.map.screenPoint(b).join(','))
        .join('');
    };
    if (mode === 'front')
      for (const [other, ids] of borders)
        for (const id of ids)
          nodes.push(
            `<path d="${seam(id, other)}" fill="none" stroke="#88ffe0" stroke-width="7" stroke-dasharray="6 3" class="front-pulse" data-front="${id}" data-other="${other}"/>`,
          );
    for (const unit of store.state.army?.groups ?? []) {
      if (unit.nation !== store.nationId || !unit.plan) continue;
      const color = corpsColor(unit.id),
        f = unit.plan,
        [x, y] = point(f.front[0]);
      nodes.push(
        ...f.front.map(
          (id) =>
            `<path data-remove-front="${unit.id}" d="${seam(id, f.opponent)}" fill="none" stroke="${color}" stroke-width="8"/>`,
        ),
        `<text x="${x}" y="${y - 8}" fill="white" stroke="#222" paint-order="stroke" stroke-width="3">${escape(unit.name ?? '제' + unit.id + '군단')}</text>`,
        path(
          f.route,
          color,
          f.kind === 'offensive' ? 15 : 8,
          `data-remove-route="${unit.id}" marker-end="url(#front-tip)"`,
        ),
      );
    }
    if (anchor) {
      const [x, y] = point(anchor);
      nodes.push(
        path(trail, g ? corpsColor(g.id) : 'white', 8),
        `<circle cx="${x}" cy="${y}" r="5" fill="white"/>`,
      );
      if (plan && mode !== 'front')
        for (const p of app.ctx.world.provinces) {
          if ((store.state.army?.control[p.id] ?? p.ownerId) !== plan.opponent) continue;
          const polys =
            p.geometry.type === 'Polygon' ? [p.geometry.coordinates] : p.geometry.coordinates;
          const d = polys
            .flatMap((poly) =>
              poly.map(
                (ring) => 'M' + ring.map((pt) => app.map.screenPoint(pt).join(',')).join('L') + 'Z',
              ),
            )
            .join('');
          nodes.unshift(`<path d="${d}" fill="url(#front-hatch)" fill-rule="evenodd"/>`);
        }
    }
    svg.innerHTML =
      '<defs><marker id="front-tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10Z" fill="context-stroke"/></marker><pattern id="front-hatch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#ffd383"/></pattern></defs>' +
      nodes.join('');
    svg.style.pointerEvents = mode ? 'auto' : 'none';
    svg.classList.toggle('front-pulse', mode === 'delete');
  }
  function reset() {
    mode = '';
    anchor = '';
    trail = [];
    draw();
  }
  function command(value: string) {
    const g = group();
    if (!g) return;
    if (value === 'rename') {
      const name = window.prompt('군단명', g.name ?? '제' + g.id + '군단')?.trim();
      if (name) change({ name: name.slice(0, 48) });
      return;
    }
    if (value === 'execute') {
      if (g.plan && store.state.resources?.nations[g.nation]?.atWarWith.includes(g.plan.opponent))
        change({ plan: { ...g.plan, running: !g.plan.running } });
      return;
    }
    if (mode === value) {
      reset();
      return;
    }
    mode = value;
    anchor = '';
    trail = [];
    borders = frontage(store.state, store.context, g.nation);
    draw();
  }
  const province = (e: PointerEvent) => {
    const r = map.getBoundingClientRect();
    return app.map.provinceAt(e.clientX - r.left, e.clientY - r.top)?.id;
  };
  svg.oncontextmenu = (e) => e.preventDefault();
  svg.onpointerdown = (e) => {
    const g = group();
    if (!g) return;
    if (mode === 'delete' && e.button === 2) {
      const selected = (e.target as SVGElement).dataset;
      if (Number(selected.removeRoute) === g.id && g.plan)
        change({ plan: { ...g.plan, route: [], kind: undefined, running: false } });
      else if (Number(selected.removeFront) === g.id) change({ plan: undefined });
      else return;
      reset();
      return;
    }
    const el = (e.target as Element).closest<SVGElement>('[data-front]');
    if (mode === 'front' && el) {
      enemy = el.dataset.other!;
      anchor = el.dataset.front!;
      trail = [anchor];
      if (e.button === 0) {
        change({ plan: { opponent: enemy, front: borders.get(enemy)!, route: [], running: false } });
        reset();
        return;
      }
    } else if ((mode === 'advance' || mode === 'offensive') && e.button === 2 && g.plan) {
      anchor = g.plan.front[0];
      trail = [];
    } else return;
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
    draw();
  };
  svg.onpointermove = (e) => {
    if (!anchor) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGElement>('[data-front]');
    const id = mode === 'front' && hit?.dataset.other === enemy ? hit.dataset.front : province(e);
    if (!id) return;
    if (mode === 'front') {
      if (borders.get(enemy)?.includes(id) && !trail.includes(id)) trail.push(id);
    } else {
      const p = group()?.plan;
      if (p) trail = invasionRoute(store.state, store.context, p.front, p.opponent, id);
    }
    draw();
  };
  svg.onpointerup = () => {
    if (!anchor) return;
    if (mode === 'front') change({ plan: { opponent: enemy, front: trail, route: [], running: false } });
    else if (group()?.plan && trail.length > 1)
      change({
        plan: {
          ...group()!.plan!,
          route: trail,
          kind: mode === 'advance' ? 'advance' : 'offensive',
          running: false,
        },
      });
    reset();
  };
  svg.onpointercancel = reset;
  return { draw, command, reset };
}
