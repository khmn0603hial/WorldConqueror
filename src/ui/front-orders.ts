import type { AtlasApp } from '../app';
import { operations } from '../engine/operation-branches';
import { borderPath, frontLayers } from './front-trace';
import { hatchPath, objectivePath } from './front-hatch';
import { corpsColor } from './corps-color';
import { troopNames } from './recruitment';
import { escape } from './icons';
import { divisionCounterScale, mapDetail } from '../render/map-detail';

export function coverageShade(divisions: number, provinces: number) {
  const ratio = divisions / Math.max(1, provinces);
  return ratio >= 1 ? 'green' : ratio >= 0.7 ? 'yellow' : 'red';
}

const assignmentPatterns = ['green', 'yellow', 'red']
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
  const zoom = app.map.zoomLevel;
  const detailed = mapDetail(zoom) >= 3;
  const font = Math.max(7, 16 * divisionCounterScale(zoom));
  const rosters = new Map<number, Map<string, number>>();
  for (const division of store.state.army?.corps ?? []) {
    if (!division.group || division.nation !== store.nationId) continue;
    const counts = rosters.get(division.group) ?? new Map<string, number>();
    const name = division.formation?.name ?? troopNames[division.type] + '사단';
    counts.set(name, (counts.get(name) ?? 0) + 1);
    rosters.set(division.group, counts);
  }
  for (const unit of store.state.army?.groups ?? []) {
    if (unit.nation !== store.nationId || !unit.plan?.front.length) continue;
    const color = corpsColor(unit.id),
      f = unit.plan,
      middle = f.front[Math.floor(f.front.length / 2)],
      [x, y] = point(middle);
    const counts = [...(rosters.get(unit.id) ?? [])];
    const total = counts.reduce((sum, [, n]) => sum + n, 0);
    const roster =
      detailed && counts.length
        ? counts.map(([name, n]) => `${name} ${n}개`).join(' · ')
        : `사단 ${total}개`;
    const stack = (id: string) => layers.get(id + ':' + f.opponent)!;
    const width = (id: string) => 8 + 6 * (stack(id).length - 1 - stack(id).indexOf(unit.id));
    nodes.push(
      ...f.front
        .filter((id) => !handles.hidden(unit.id, id))
        .map(
          (id) =>
            `<path data-remove-front="${unit.id}" d="${seam(id, f.opponent)}" fill="none" stroke="${color}" stroke-width="${width(id)}" stroke-linecap="round"/>`,
        ),
      `<text class="front-assignment-label" x="${x}" y="${y - font * (2 + stack(middle).indexOf(unit.id) * 1.15)}" font-size="${font}" fill="white" stroke="#222" paint-order="stroke" stroke-width="${Math.max(1, font * 0.1875)}">${escape(unit.name ?? '제' + unit.id + '군단')} · ${escape(roster)}</text>`,
    );
    for (const [index, branch] of operations(f).entries()) {
      const attrs = `data-remove-route="${unit.id}" data-index="${index}"`;
      const wide = branch.kind === 'offensive';
      const running =
        f.running && store.state.resources?.nations[unit.nation]?.atWarWith.includes(f.opponent);
      const marker = `marker-end="url(#${wide ? 'front-wide' : 'front-tip'})"`;
      const width = wide ? 15 : 8;
      const objective = objectivePath(
        app,
        branch.objectives?.length ? branch.objectives : [branch.route.at(-1)!],
      );
      nodes.push(
        `<path d="${objective}" ${attrs} class="operation-objective" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`,
      );
      nodes.push(path(branch.route, color, width, `${attrs} ${marker}`));
      if (running)
        nodes.push(path(branch.route, corpsColor(unit.id, 72), width, 'class="front-runner"'));
      if (mode === 'delete' && unit.id === active)
        nodes.push(path(branch.route, 'transparent', 24, attrs));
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

export function frontMarkup(nodes: string[]) {
  return (
    '<defs><marker id="front-wide" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L12 6L0 12L4 6Z" fill="context-stroke"/></marker><marker id="front-tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10Z" fill="context-stroke"/></marker><pattern id="front-hatch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#ffd383"/></pattern>' +
    assignmentPatterns +
    '</defs>' +
    nodes.join('')
  );
}
