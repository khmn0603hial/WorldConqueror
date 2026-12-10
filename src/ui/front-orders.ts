import type { AtlasApp } from '../app';
import { operations } from '../engine/operation-branches';
import { operationRunner, borderPath, frontLayers } from './front-trace';
import { hatchPath } from './front-hatch';
import { corpsColor } from './corps-color';
import { troopNames } from './recruitment';
import { escape } from './icons';

export function coverageShade(divisions: number, provinces: number) {
  const ratio = divisions / Math.max(1, provinces);
  return ratio >= 1 ? 'green' : ratio >= 0.7 ? 'yellow' : 'red';
}

export const assignmentPatterns = ['green', 'yellow', 'red']
  .map(
    (id, i) =>
      `<pattern id="assign-${id}" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="${['#4ae678', '#ffdb48', '#ff554a'][i]}" stroke-width="3"/></pattern>`,
  )
  .join('');

export function frontOrders(
  app: AtlasApp,
  mode: string,
  active: number | undefined,
  selected: Set<number>,
  handles: { hidden(group: number, id: string): boolean },
) {
  const store = app.ctx.construction,
    nodes: string[] = [];
  const point = (id: string) => app.map.screenPoint(app.ctx.index.provinces.get(id)!.center);
  const path = (ids: string[], color: string, width: number, attrs = '') =>
    ids.length
      ? `<polyline points="${ids.map((id) => point(id).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" ${attrs}/>`
      : '';
  const seam = (id: string, other: string) => borderPath(app, id, other);
  const layers = frontLayers(app);
  const rosters = new Map<number, Map<string, number>>();
  for (const division of store.state.army?.corps ?? []) {
    if (!division.group || division.nation !== store.nationId) continue;
    const counts = rosters.get(division.group) ?? new Map<string, number>();
    const name = division.formation?.name ?? troopNames[division.type] + '사단';
    counts.set(name, (counts.get(name) ?? 0) + 1);
    rosters.set(division.group, counts);
  }
  for (const unit of store.state.army?.groups ?? []) {
    if (unit.nation !== store.nationId || !unit.plan) continue;
    const color = corpsColor(unit.id),
      f = unit.plan,
      middle = f.front[Math.floor(f.front.length / 2)],
      [x, y] = point(middle);
    const roster = [...(rosters.get(unit.id) ?? [])].map(([name, n]) => `${name} ${n}개`).join(' · ');
    const stack = (id: string) => layers.get(id + ':' + f.opponent)!;
    const width = (id: string) => 8 + 6 * (stack(id).length - 1 - stack(id).indexOf(unit.id));
    nodes.push(
      ...f.front
        .filter((id) => !handles.hidden(unit.id, id))
        .map(
          (id) =>
            `<path data-remove-front="${unit.id}" d="${seam(id, f.opponent)}" fill="none" stroke="${color}" stroke-width="${width(id)}" stroke-linecap="round"/>`,
        ),
      `<text x="${x}" y="${y - 32 - stack(middle).indexOf(unit.id) * 18}" fill="white" stroke="#222" paint-order="stroke" stroke-width="3">${escape(unit.name ?? '제' + unit.id + '군단')} · ${escape(roster || '배정 사단 0개')}</text>`,
    );
    for (const [index, branch] of operations(f).entries()) {
      const attrs = `data-remove-route="${unit.id}" data-index="${index}"`;
      const wide = branch.kind === 'offensive';
      nodes.push(
        path(
          branch.route,
          color,
          wide ? 15 : 8,
          `${attrs} marker-end="url(#${wide ? 'front-wide' : 'front-tip'})"`,
        ),
      );
      if (mode === 'delete' && unit.id === active)
        nodes.push(path(branch.route, 'transparent', 24, attrs));
      nodes.push(operationRunner(app, unit.nation, { ...f, ...branch }));
    }
    if (mode === 'assign') {
      const count = store.state.army!.corps.filter(
        (u) => u.group === unit.id || (u.nation === unit.nation && selected.has(u.id)),
      ).length;
      const shade = coverageShade(count, f.front.length);
      nodes.unshift(
        `<path d="${hatchPath(app, f.front)}" fill="url(#assign-${shade})" fill-rule="evenodd" data-assign="${unit.id}"/>`,
      );
    }
  }
  return nodes;
}
