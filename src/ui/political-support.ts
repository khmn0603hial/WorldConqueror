import type { State } from '../types/world';
import { escape } from './icons';
import { supportHints } from './support-hints';
import { partyNames, partyColors, initialPopularity } from '../engine/politics';
import type { UiContext } from './context';
export function politicalSupport(
  ctx: UiContext,
  id: string,
  values = ctx.construction.state.politics?.[id]?.popularity ?? initialPopularity(id),
  region?: State,
) {
  const parties = partyNames(id),
    PARTY_COLORS = partyColors(id);
  let start = 0;
  const hints = supportHints(ctx, id, region).map(
    (hint, index) => `${parties[index]} · ${values[index].toFixed(1)}%\n${hint}`,
  );
  const slices: { end: number; hint: string }[] = [];
  const stops = values.map((v, i) => {
    const end = start + v;
    const stop = `${PARTY_COLORS[i]} ${start}% ${end}%`;
    start = end;
    if (v > 0) slices.push({ end, hint: hints[i] });
    return stop;
  });
  return `<div class="political-support"><div class="political-support-pie" role="img" aria-label="정당 지지율" data-support-hints="${escape(JSON.stringify(slices))}" data-hint="${escape(slices[0]?.hint ?? '정당 지지율')}" style="background:conic-gradient(${stops.join(',')})"></div><ul>${parties.map((party, i) => (party ? `<li tabindex="0" data-hint="${escape(hints[i])}"><i style="background:${PARTY_COLORS[i]}"></i>${party} <b>${values[i].toFixed(1)}%</b></li>` : '')).join('')}</ul></div>`;
}
