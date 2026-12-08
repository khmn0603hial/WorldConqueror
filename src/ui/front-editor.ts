import { planningArea, hatchPath } from './front-hatch';
import { cursorBorder, extendTrace, borderPath, frontLayers } from './front-trace';
import '../styles/front-editor.css';
import type { AtlasApp } from '../app';
import type { FrontPlan } from '../types/army';
import { editCorpsPlan, frontage, invasionRoute } from '../engine/front-plans';
import { corpsColor } from './corps-color';
import { escape } from './icons';

export function bindFrontEditor(app: AtlasApp, groupId: () => number, refreshMenu: () => void) {
  const store = app.ctx.construction;
  const map = document.querySelector<HTMLCanvasElement>('#world-map')!;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'front-editor');
  map.after(svg);
  let mode = '',
    anchor = '',
    enemy = '',
    trail: string[] = [];
  let hatchIds: string[] = [],
    hatchFrame = '',
    hatch = '';
  let borders = new Map<string, string[]>();
  const group = () =>
    store.state.army?.groups?.find((g) => g.id === groupId() && g.nation === store.nationId);
  const change = (patch: { name?: string; plan?: FrontPlan }) =>
    store.editGovernment((state) => editCorpsPlan(state, groupId(), patch), 'automatic');
  const point = (id: string) => app.map.screenPoint(app.ctx.index.provinces.get(id)!.center);
  function draw() {
    Object.assign(svg.style, {
      left: map.offsetLeft + 'px',
      top: map.offsetTop + 'px',
      width: map.offsetWidth + 'px',
      height: map.offsetHeight + 'px',
    });
    const g = group(),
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
    const seam = (id: string, other: string) => borderPath(app, id, other);
    const layers = frontLayers(app);
    for (const unit of store.state.army?.groups ?? []) {
      if (unit.nation !== store.nationId || !unit.plan) continue;
      const color = corpsColor(unit.id),
        f = unit.plan,
        [x, y] = point(f.front[0]);
      const stack = (id: string) => layers.get(id + ':' + f.opponent)!;
      const width = (id: string) => 8 + 6 * (stack(id).length - 1 - stack(id).indexOf(unit.id));
      nodes.push(
        ...f.front.map(
          (id) =>
            `<path data-remove-front="${unit.id}" d="${seam(id, f.opponent)}" fill="none" stroke="${color}" stroke-width="${width(id)}" stroke-linecap="round"/>`,
        ),
        `<text x="${x}" y="${y - 8 - stack(f.front[0]).indexOf(unit.id) * 16}" fill="white" stroke="#222" paint-order="stroke" stroke-width="3">${escape(unit.name ?? '제' + unit.id + '군단')}</text>`,
        path(
          f.route,
          color,
          f.kind === 'offensive' ? 15 : 8,
          `data-remove-route="${unit.id}" marker-end="url(#${f.kind === 'offensive' ? 'front-wide' : 'front-tip'})"`,
        ),
      );
      if (mode === 'delete' && unit.id === g?.id && f.route.length) {
        const [endX, endY] = point(f.route[f.route.length - 1]);
        nodes.push(
          path(f.route, 'transparent', 24, `data-remove-route="${unit.id}"`),
          `<circle cx="${endX}" cy="${endY}" r="16" fill="transparent" data-remove-route="${unit.id}"/>`,
        );
      }
      if (
        f.running &&
        f.route.length > 1 &&
        store.state.resources?.nations[g?.nation ?? unit.nation]?.atWarWith.includes(f.opponent)
      ) {
        const d = 'M' + f.route.map((id) => point(id).join(',')).join(' L');
        const phase = -(performance.now() % 1800);
        nodes.push(
          `<path class="front-runner" d="M-9 -6L5 0L-9 6L-5 0Z" style="offset-path:path('${d}');animation-delay:${phase}ms"/>`,
        );
      }
    }
    if (mode === 'front' || mode === 'trace')
      for (const [other, ids] of borders)
        for (const id of ids)
          nodes.push(
            `<path d="${seam(id, other)}" fill="none" stroke="#88ffe0" stroke-width="7" stroke-dasharray="6 3" class="front-pulse" data-front="${id}" data-other="${other}"/>`,
          );
    if (anchor) {
      const [x, y] = point(anchor);
      nodes.push(
        mode === 'front' || mode === 'trace'
          ? trail
              .map(
                (id) =>
                  `<path d="${seam(id, enemy)}" stroke="#fff3af" stroke-width="6" stroke-dasharray=".1 8" stroke-linecap="round" fill="none" pointer-events="none"/>`,
              )
              .join('')
          : path(trail, g ? corpsColor(g.id) : 'white', 8),
        mode === 'trace' ? '' : `<circle cx="${x}" cy="${y}" r="5" fill="white"/>`,
      );
    }
    if (hatchIds.length) {
      const frame = [...app.map.screenPoint([0, 0]), ...app.map.screenPoint([10, 10])].join(',');
      if (frame !== hatchFrame) {
        hatchFrame = frame;
        hatch = hatchPath(app, hatchIds);
      }
      nodes.unshift(
        `<path data-planning-area="" d="${hatch}" fill="url(#front-hatch)" fill-rule="evenodd" pointer-events="none"/>`,
      );
    }
    svg.classList.toggle('editing', Boolean(mode));
    svg.innerHTML =
      '<defs><marker id="front-wide" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L12 6L0 12L4 6Z" fill="context-stroke"/></marker><marker id="front-tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10Z" fill="context-stroke"/></marker><pattern id="front-hatch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#ffd383"/></pattern></defs>' +
      nodes.join('');
    svg.style.pointerEvents = mode ? 'auto' : 'none';
    svg.classList.toggle('front-pulse', mode === 'delete');
  }
  function reset() {
    mode = '';
    hatchIds = [];
    hatchFrame = '';
    hatch = '';
    anchor = '';
    trail = [];
    draw();
    refreshMenu();
  }
  function command(value: string) {
    const g = group();
    if (!g) return;
    if (value === 'cancel') {
      reset();
      return;
    }
    if (value === 'rename') {
      const name = window.prompt('군단명', g.name ?? '제' + g.id + '군단')?.trim();
      if (name) change({ name: name.slice(0, 48) });
      return;
    }
    if (value === 'execute') {
      if (g.plan?.route.length) change({ plan: { ...g.plan, running: !g.plan.running } });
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
    hatchIds = planningArea(app, mode, borders, g.plan);
    hatchFrame = '';
    draw();
  }
  const province = (e: PointerEvent) => {
    const r = map.getBoundingClientRect();
    return app.map.provinceAt(e.clientX - r.left, e.clientY - r.top)?.id;
  };
  svg.oncontextmenu = (e) => e.preventDefault();
  svg.onpointerdown = (e) => {
    const g = group();
    if (!g || e.button === 1) return;
    if (mode === 'delete' && (e.button === 0 || e.button === 2)) {
      const hit = document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((el) => el.matches(`[data-remove-route="${g.id}"],[data-remove-front="${g.id}"]`));
      if (!hit) return;
      const selected = (hit as SVGElement).dataset;
      if (Number(selected.removeRoute) === g.id && g.plan)
        change({ plan: { ...g.plan, route: [], kind: undefined, running: false } });
      else if (Number(selected.removeFront) === g.id) change({ plan: undefined });
      else return;
      reset();
      return;
    }
    if (mode === 'trace') {
      if (e.button === 2) {
        reset();
        return;
      }
      const r = map.getBoundingClientRect();
      const hit = cursorBorder(
        app,
        province(e),
        e.clientX - r.left,
        e.clientY - r.top,
        borders,
        anchor ? enemy : '',
      );
      if (!hit) return;
      if (!anchor) {
        anchor = hit.id;
        enemy = hit.enemy;
        trail = [anchor];
        draw();
        return;
      }
      trail = extendTrace(
        trail,
        hit.id,
        borders.get(enemy)!,
        (id) => app.ctx.index.provinces.get(id)!.neighborIds,
      );
      change({ plan: { opponent: enemy, front: trail, route: [], running: false } });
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
    if (mode === 'trace') {
      const r = map.getBoundingClientRect();
      const snap = cursorBorder(app, province(e), e.clientX - r.left, e.clientY - r.top, borders, enemy);
      if (snap && snap.id !== trail.at(-1)) {
        trail = extendTrace(
          trail,
          snap.id,
          borders.get(enemy)!,
          (id) => app.ctx.index.provinces.get(id)!.neighborIds,
        );
        draw();
      }
      return;
    }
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
    if (mode === 'trace' || !anchor) return;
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
  document.addEventListener('keydown', (e) => {
    if (
      mode &&
      (e.key === 'Escape' ||
        (e.code === 'KeyX' && !(e.target as Element)?.closest('input,textarea,[contenteditable=true]')))
    )
      reset();
  });
  document.addEventListener('click', (e) => {
    if (mode && (e.target as Element).closest('[data-units]')) reset();
  });
  return { draw, command, reset, mode: () => mode };
}
