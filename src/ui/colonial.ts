import type { UiContext } from './context';
import { colonies, colonialLaws, initialResistance } from '../engine/occupation';
import { escape } from './icons';
export function colonialPanel(ctx: UiContext, nation: string) {
  const { state, context } = ctx.construction;
  const owned = colonies(state, context).filter((region) => region.owner === nation);
  if (!owned.length) return '';
  const law = state.army?.colonialLaws?.[nation] ?? 'balanced';
  return `<section><h3>점령지</h3><label>식민지법 <select data-colonial-law>${Object.entries(
    colonialLaws,
  )
    .map(
      ([id, entry]) =>
        `<option value="${id}" ${id === law ? 'selected' : ''}>${entry.name} · 장비 ${entry.equipment} · 저항 ${entry.change > 0 ? '+' : ''}${entry.change}%p/일</option>`,
    )
    .join(
      '',
    )}</select></label><p>프로빈스 5개당 보병 장비 소모 · 장비가 부족하면 저항 증가</p><ul>${owned
    .map(({ key, region, count }) => {
      const resistance = state.army?.occupation?.[key]?.resistance ?? initialResistance;
      return `<li><span role="img" aria-label="저항도 ${resistance.toFixed(1)}%" style="display:inline-block;width:26px;height:26px;vertical-align:middle;border-radius:50%;background:conic-gradient(hsl(${110 * (1 - resistance / 100)} 72% 42%) ${resistance}%,#c9c2ac 0)"> </span>${escape(region.name)} · 저항 ${(state.army?.occupation?.[key]?.resistance ?? initialResistance).toFixed(1)}% · 전일 장비 ${state.army?.occupation?.[key]?.supplied ?? 0} · 필요 ${colonialLaws[law].equipment * Math.ceil(count / 5)}/일</li>`;
    })
    .join('')}</ul></section>`;
}
