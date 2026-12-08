import type { UiContext } from './context';
import type { Province } from '../types/world';
const water = new WeakMap<Province, string>();
export function engagementMap(ctx: UiContext, p: Province, origins: Set<string>) {
  const [cx, cy] = p.center,
    dx = Math.max(0.1, Math.min(180, p.bounds[2] - p.bounds[0])) * 1.9,
    dy = Math.max(0.1, p.bounds[3] - p.bounds[1]) * 1.9;
  const paths = [...p.neighborIds, p.id]
    .map((id) => {
      const site = ctx.index.provinces.get(id);
      if (!site) return '';
      const g = site.geometry,
        poly = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      const d = poly
        .flatMap((rings) =>
          rings.map(
            (ring) =>
              ring
                .map(([x, y], i) => `${i ? 'L' : 'M'}${cx + ((x - cx + 540) % 360) - 180} ${-y}`)
                .join(' ') + 'Z',
          ),
        )
        .join(' ');
      return `<path d="${d}" fill="${id === p.id ? '#9b6457' : origins.has(id) ? '#85996c' : '#616e69'}" fill-rule="evenodd" stroke="#dfd6b7" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
    })
    .join('');
  let rivers = water.get(p);
  if (rivers === undefined) {
    rivers = ctx.world.terrain.rivers
      .filter((r) => {
        const [w, s, e, n] = r.bounds;
        return (
          n >= cy - dy / 2 &&
          s <= cy + dy / 2 &&
          [-360, 0, 360].some((offset) => e + offset >= cx - dx / 2 && w + offset <= cx + dx / 2)
        );
      })
      .map((r) => {
        const lines =
          r.geometry.type === 'LineString' ? [r.geometry.coordinates] : r.geometry.coordinates;
        const d = lines
          .map((line) =>
            line
              .map(([x, y], i, pts) => {
                const lon = cx + ((x - cx + 540) % 360) - 180;
                const restart =
                  !i || Math.abs(lon - (cx + ((pts[i - 1][0] - cx + 540) % 360) - 180)) > 180;
                return (restart ? 'M' : 'L') + lon + ' ' + -y;
              })
              .join(' '),
          )
          .join(' ');
        return `<path d="${d}" fill="none" stroke="#80d8ef" stroke-width="${r.rank < 3 ? 3 : 2}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
      })
      .join('');
    water.set(p, rivers);
  }
  return `<svg aria-label="공격 출발지와 교전 프로빈스 및 강" viewBox="${cx - dx / 2} ${-cy - dy / 2} ${dx} ${dy}">${paths}${rivers}</svg>`;
}
