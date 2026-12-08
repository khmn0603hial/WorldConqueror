import { fallbackSite } from '../engine/fallback-line';
import { crosses } from './fallback-editor';
import type { AtlasApp } from '../app';
import type { Coordinate } from '../types/world';
import type { FrontPlan } from '../types/army';
import { frontEdges } from '../render/front-edges';
import { frontage } from '../engine/front-plans';
import { cursorBorder, extendTrace, borderPath } from './front-trace';

type Chain = { ids: string[]; ends: Coordinate[] };
function chains(app: AtlasApp, ids: string[], enemy: string): Chain[] {
  const edges: { id: string; a: string; b: string }[] = [];
  const adjacent = new Map<string, number[]>(),
    points = new Map<string, Coordinate>();
  const key = (p: Coordinate) => p.map((x) => x.toFixed(4)).join(',');
  for (const id of ids) {
    const p = app.ctx.index.provinces.get(id)!;
    for (const other of p.neighborIds) {
      const q = app.ctx.index.provinces.get(other);
      if (!q || (app.ctx.construction.state.army?.control[other] ?? q.ownerId) !== enemy) continue;
      for (const [a, b] of frontEdges(p, q)) {
        const ka = key(a),
          kb = key(b);
        if (ka === kb) continue;
        const i = edges.push({ id, a: ka, b: kb }) - 1;
        for (const [k, pt] of [
          [ka, a],
          [kb, b],
        ] as const) {
          points.set(k, pt);
          const list = adjacent.get(k) ?? [];
          list.push(i);
          adjacent.set(k, list);
        }
      }
    }
  }
  const used = new Set<number>(),
    result: Chain[] = [];
  for (const start of [...adjacent.keys()].sort(
    (a, b) => adjacent.get(a)!.length - adjacent.get(b)!.length,
  )) {
    let at = start;
    const ordered: string[] = [];
    while (true) {
      const i = adjacent.get(at)?.find((v) => !used.has(v));
      if (i === undefined) break;
      used.add(i);
      const edge = edges[i];
      if (!ordered.includes(edge.id)) ordered.push(edge.id);
      at = edge.a === at ? edge.b : edge.a;
    }
    if (ordered.length) result.push({ ids: ordered, ends: [points.get(start)!, points.get(at)!] });
  }
  return result;
}

export function bindFrontHandles(
  app: AtlasApp,
  svg: SVGSVGElement,
  selected: () => { id: number; nation: string; plan?: FrontPlan; fallback?: string[] } | undefined,
  free: () => boolean,
  save: (p: FrontPlan) => void,
  draw: () => void,
  saveFallback: (line: string[]) => void,
) {
  let alt = false,
    visible: Chain[] = [];
  let drag:
    | {
        pointer: number;
        group: number;
        plan?: FrontPlan;
        fallback?: string[];
        chain: Chain;
        reverse: boolean;
        trail: string[];
        borders: Map<string, string[]>;
      }
    | undefined;
  const reset = () => {
    if (!alt && !drag) return;
    alt = false;
    drag = undefined;
    draw();
  };
  window.addEventListener('blur', reset);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag) {
      reset();
      return;
    }
    if (
      e.key !== 'Alt' ||
      !(selected()?.plan || selected()?.fallback?.length) ||
      !free() ||
      (e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true]')
    )
      return;
    e.preventDefault();
    if (!alt) {
      alt = true;
      draw();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') {
      e.preventDefault();
      alt = false;
      draw();
    }
  });
  svg.addEventListener(
    'pointerdown',
    (e) => {
      const target = (e.target as Element).closest<SVGElement>('[data-front-handle]');
      const g = selected();
      if (!alt || !free() || e.button !== 0 || !target || !g || (!g.plan && !g.fallback?.length)) return;
      const chain = visible[Number(target.dataset.frontHandle)],
        reverse = target.dataset.end === '0';
      drag = {
        pointer: e.pointerId,
        group: g.id,
        plan: g.plan,
        fallback: g.fallback,
        chain,
        reverse,
        trail: reverse ? [...chain.ids].reverse() : [...chain.ids],
        borders: g.plan
          ? frontage(app.ctx.construction.state, app.ctx.construction.context, g.nation)
          : new Map([
              [
                '',
                [...app.ctx.construction.context.profiles.keys()].filter((id) =>
                  fallbackSite(app.ctx.construction.state, app.ctx.construction.context, g.nation, id),
                ),
              ],
            ]),
      };
      svg.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
      e.preventDefault();
      draw();
    },
    true,
  );
  svg.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || e.pointerId !== drag.pointer || e.buttons & 4) return;
      const r = svg.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
      const province = app.map.provinceAt(x, y)?.id;
      const enemy = drag.plan?.opponent ?? '';
      const allowed = drag.borders.get(enemy) ?? [];
      const id = drag.plan ? cursorBorder(app, province, x, y, drag.borders, enemy)?.id : province;
      if (!id || id === drag.trail.at(-1) || !allowed.includes(id)) return;
      const next = extendTrace(
        drag.trail,
        id,
        allowed,
        (id) => app.ctx.index.provinces.get(id)!.neighborIds,
      );
      if (!drag.fallback || next.length >= 2) drag.trail = next;
      draw();
    },
    true,
  );
  svg.addEventListener(
    'pointerup',
    (e) => {
      if (!drag || e.pointerId !== drag.pointer) return;
      const d = drag,
        g = selected();
      drag = undefined;
      e.stopImmediatePropagation();
      if (g?.id === d.group && d.fallback && g.fallback === d.fallback) {
        const line = d.reverse ? [...d.trail].reverse() : d.trail;
        if (line.join('|') !== d.fallback.join('|')) saveFallback(line);
      } else if (
        d.plan &&
        g?.id === d.group &&
        g.plan &&
        g.plan.opponent === d.plan.opponent &&
        g.plan.front.join('|') === d.plan.front.join('|')
      ) {
        const trail = d.reverse ? [...d.trail].reverse() : d.trail;
        if (trail.join('|') !== d.chain.ids.join('|'))
          save({
            ...g.plan,
            front: [...new Set([...g.plan.front.filter((id) => !d.chain.ids.includes(id)), ...trail])],
          });
      }
      draw();
    },
    true,
  );
  svg.addEventListener('pointercancel', reset);
  return {
    hidden: (id: number, province: string) => drag?.group === id && drag.chain.ids.includes(province),
    hidingFallback: (id: number) => drag?.group === id && !!drag.fallback,
    markup() {
      const g = selected();
      if ((!alt && !drag) || !g || !free()) return '';
      const line = drag?.trail ?? g.fallback ?? [];
      const point = (id: string) => app.ctx.index.provinces.get(id)!.center;
      visible = g.plan
        ? chains(app, drag?.trail ?? g.plan.front, g.plan.opponent)
        : line.length >= 2
          ? [{ ids: line, ends: [point(line[0]), point(line.at(-1)!)] }]
          : [];
      const preview = drag?.fallback
        ? crosses(
            line.map((id) => app.map.screenPoint(point(id))),
            '#ffeba2',
            g.id,
          )
        : drag && g.plan
          ? drag.trail
              .map(
                (id) =>
                  `<path d="${borderPath(app, id, g.plan!.opponent)}" fill="none" stroke="#fff3af" stroke-width="6" stroke-dasharray=".1 8" stroke-linecap="round"/>`,
              )
              .join('')
          : '';
      return (
        preview +
        visible
          .flatMap((c, i) =>
            c.ends.map((pt, end) => {
              const [x, y] = app.map.screenPoint(pt);
              return `<circle data-front-handle="${i}" data-end="${end}" cx="${x}" cy="${y}" r="8" fill="#fff0b4" stroke="#273e37" stroke-width="3" style="pointer-events:all;cursor:grab"><title>${g.plan ? '전선' : '후퇴선'} 끝점 이동</title></circle>`;
            }),
          )
          .join('')
      );
    },
    reset,
  };
}
