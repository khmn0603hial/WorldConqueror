import { parties, PARTY_COLORS, initialPopularity } from '../engine/politics';
import type { UiContext } from './context';
export function politicalSupport(
  ctx: UiContext,
  id: string,
  values = ctx.construction.state.politics?.[id]?.popularity ?? initialPopularity(id),
) {
  let start = 0;
  const stops = values.map((v, i) => {
    const end = start + v;
    const stop = `${PARTY_COLORS[i]} ${start}% ${end}%`;
    start = end;
    return stop;
  });
  return `<div class="political-support"><div class="political-support-pie" role="img" aria-label="정당 지지율" style="background:conic-gradient(${stops.join(',')})"></div><ul>${parties.map((party, i) => `<li><i style="background:${PARTY_COLORS[i]}"></i>${party} <b>${values[i].toFixed(1)}%</b></li>`).join('')}</ul></div>`;
}
