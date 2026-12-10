import { relationPairs, relation } from '../engine/coalitions';
import { partyNames, partyColors } from '../engine/politics';
import type { PoliticsState } from '../types/politics';
const points = [
  [61, 35],
  [269, 35],
  [61, 153],
  [269, 153],
];
export function partyRelations(p: PoliticsState, id: string) {
  const parties = partyNames(id),
    PARTY_COLORS = partyColors(id);
  return `<h3>정당 관계도</h3><svg class="party-relations" viewBox="0 0 330 187" role="img" aria-label="정당 관계도, −5에서 +5">
    <defs>${['#25643d', '#9a352e', '#28578b'].map((c, i) => `<marker id="relation-tip-${i}" orient="auto-start-reverse" markerWidth="7" markerHeight="7" refX="6" refY="3.5"><path d="M0 0 L7 3.5 L0 7Z" fill="${c}"/></marker>`).join('')}</defs>
    ${relationPairs
      .map(([a, b]) => {
        const [x, y] = points[a],
          [tx, ty] = points[b],
          dx = tx - x,
          dy = ty - y,
          len = Math.hypot(dx, dy);
        const value = relation(p, a, b),
          type = value > 0 ? 0 : value < 0 ? 1 : 2,
          color = ['#25643d', '#9a352e', '#28578b'][type];
        const mx = (x + tx) / 2 + (a === 0 && b === 3 ? -14 : a === 1 && b === 2 ? 14 : 0),
          my = (y + ty) / 2;
        const start = [x + (dx * 41) / len, y + (dy * 23) / len],
          end = [tx - (dx * 41) / len, ty - (dy * 23) / len];
        return `<g><title>${parties[a]} ↔ ${parties[b]}: ${value.toFixed(1)}</title><line x1="${start[0]}" y1="${start[1]}" x2="${end[0]}" y2="${end[1]}" stroke="${color}" stroke-width="1.5" marker-start="url(#relation-tip-${type})" marker-end="url(#relation-tip-${type})"/><text x="${mx}" y="${my + 4}" fill="${color}" stroke="#eadbbb" stroke-width="4" paint-order="stroke">${value > 0 ? '+' : ''}${value.toFixed(1)}</text></g>`;
      })
      .join('')}
    ${points.map(([x, y], i) => `<rect x="${x - 50}" y="${y - 14}" width="100" height="28" rx="4" fill="#31342e" stroke="${PARTY_COLORS[i]}"/><text x="${x}" y="${y + 4}" fill="#f7eee0">${parties[i]}</text>`).join('')}</svg>`;
}
