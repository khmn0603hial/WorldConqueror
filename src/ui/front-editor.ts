import { assignmentPatterns, coverageShade, frontOrders } from './front-orders';
import { assignFront, removeOperation } from '../engine/operation-branches';
import { bindFallback } from './fallback-editor';
import { bindFrontHandles } from './front-handles';
import { planningArea, hatchPath } from './front-hatch';
import { tracePreview, cursorBorder, extendTrace, provinceUnderPointer } from './front-trace';
import '../styles/front-editor.css';
import type { AtlasApp } from '../app';
import type { FrontPlan } from '../types/army';
import { borderSections, editCorpsPlan, frontage, invasionRoute } from '../engine/front-plans';
import { corpsColor } from './corps-color';

export function bindFrontEditor(
  app: AtlasApp,
  groupId: () => number,
  refreshMenu: () => void,
  selected: Set<number>,
) {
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
  let sections: string[][] = [];
  let borders = new Map<string, string[]>();
  const group = () =>
    store.state.army?.groups?.find((g) => g.id === groupId() && g.nation === store.nationId);
  const change = (patch: { name?: string; plan?: FrontPlan }) =>
    store.editGovernment((state) => editCorpsPlan(state, groupId(), patch), 'automatic');
  const handles = bindFrontHandles(
    app,
    svg,
    group,
    () => !mode,
    (plan) => change({ plan }),
    draw,
    (line) => fallback.save(line),
  );
  const fallback = bindFallback(app, svg, map, () => mode, groupId, draw, reset);
  function draw() {
    Object.assign(svg.style, {
      left: map.offsetLeft + 'px',
      top: map.offsetTop + 'px',
      width: map.offsetWidth + 'px',
      height: map.offsetHeight + 'px',
    });
    const g = group(),
      nodes: string[] = [];
    if (
      !mode &&
      !store.state.army?.groups?.some(
        (u) => u.nation === store.nationId && (u.plan || u.fallback?.length),
      )
    ) {
      if (svg.childNodes.length) svg.replaceChildren();
      svg.style.pointerEvents = 'none';
      return;
    }
    nodes.push(...frontOrders(app, mode, g?.id, selected, handles));
    nodes.push(tracePreview(app, mode, borders, anchor, trail, enemy, g ? corpsColor(g.id) : 'white'));
    if (hatchIds.length) {
      const frame = [...app.map.screenPoint([0, 0]), ...app.map.screenPoint([10, 10])].join(',');
      if (frame !== hatchFrame) {
        hatchFrame = frame;
        const count = store.state.army?.corps.filter((u) => u.group === g?.id).length ?? 0;
        const zones =
          mode === 'front' || mode === 'trace'
            ? sections.map((ids) => ({
                ids,
                pattern: 'assign-' + coverageShade(count, ids.length),
              }))
            : [{ ids: hatchIds, pattern: 'front-hatch' }];
        hatch = zones
          .map(
            ({ ids, pattern }) =>
              `<path d="${hatchPath(app, ids)}" data-planning-area="" fill="url(#${pattern})" fill-rule="evenodd" pointer-events="none"/>`,
          )
          .join('');
      }
      nodes.unshift(hatch);
    }
    const grips = handles.markup();
    nodes.push(fallback.markup(handles.hidingFallback), grips);
    svg.classList.toggle('editing', Boolean(mode || grips));
    svg.innerHTML =
      '<defs><marker id="front-wide" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L12 6L0 12L4 6Z" fill="context-stroke"/></marker><marker id="front-tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10Z" fill="context-stroke"/></marker><pattern id="front-hatch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#ffd383"/></pattern>' +
      assignmentPatterns +
      '</defs>' +
      nodes.join('');
    svg.style.pointerEvents = mode ? 'auto' : 'none';
    svg.classList.toggle('front-pulse', mode === 'delete');
  }
  function reset() {
    fallback.clear();
    handles.reset();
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
      if (g.plan && (g.plan.route.length || g.plan.stance === 'aggressive'))
        change({ plan: { ...g.plan, running: !g.plan.running } });
      return;
    }
    if (mode === value) {
      reset();
      return;
    }
    fallback.clear();
    mode = value;
    anchor = '';
    trail = [];
    borders = frontage(store.state, store.context, g.nation);
    sections = [...borders.values()].flatMap((ids) => borderSections(store.context, ids));
    hatchIds = planningArea(app, mode, borders, g.plan);
    hatchFrame = '';
    draw();
  }
  svg.oncontextmenu = (e) => e.preventDefault();
  svg.onpointerdown = (e) => {
    const g = group();
    if (!g || e.button === 1) return;
    if (mode === 'assign' && e.button === 0) {
      const hit = (e.target as SVGElement).closest<SVGElement>('[data-assign],[data-remove-front]');
      if (!hit) return;
      const id = Number(hit.dataset.assign ?? hit.dataset.removeFront);
      store.editGovernment((s) => assignFront(s, id, selected), 'automatic');
      reset();
      return;
    }
    if (mode === 'delete' && (e.button === 0 || e.button === 2)) {
      const hit = document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((el) => el.matches(`[data-remove-route="${g.id}"],[data-remove-front="${g.id}"]`));
      if (!hit) return;
      const selected = (hit as SVGElement).dataset;
      if (Number(selected.removeRoute) === g.id && g.plan)
        change({ plan: removeOperation(g.plan, Number(selected.index ?? 0)) });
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
        provinceUnderPointer(app, map, e),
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
      change({ plan: { opponent: enemy, front: trail, route: [], running: false, stance: 'active' } });
      reset();
      return;
    }
    const el = (e.target as Element).closest<SVGElement>('[data-front]');
    if (mode === 'front' && el) {
      enemy = el.dataset.other!;
      anchor = el.dataset.front!;
      const section = borderSections(store.context, borders.get(enemy)!).find((ids) =>
        ids.includes(anchor),
      )!;
      borders.set(enemy, section);
      trail = [anchor];
      if (e.button === 0) {
        change({
          plan: {
            opponent: enemy,
            front: borders.get(enemy)!,
            route: [],
            running: false,
            stance: 'active',
          },
        });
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
      const snap = cursorBorder(
        app,
        provinceUnderPointer(app, map, e),
        e.clientX - r.left,
        e.clientY - r.top,
        borders,
        enemy,
      );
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
    const id =
      mode === 'front' && hit?.dataset.other === enemy
        ? hit.dataset.front
        : provinceUnderPointer(app, map, e);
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
    if (mode === 'front')
      change({ plan: { opponent: enemy, front: trail, route: [], running: false, stance: 'active' } });
    else if (group()?.plan && trail.length > 1)
      change({
        plan: {
          ...group()!.plan!,
          ...(group()!.plan!.route.length
            ? {
                branches: [
                  ...(group()!.plan!.branches ?? []),
                  { route: trail, kind: mode === 'advance' ? 'advance' : 'offensive' },
                ],
              }
            : { route: trail, kind: mode === 'advance' ? 'advance' : 'offensive' }),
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
