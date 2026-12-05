import { assignedPeople } from '../engine/characters';
import { ideologyOrigins, regionalProfile, rulingBloc } from '../engine/regional-politics';
import type { State } from '../types/world';
import type { UiContext } from './context';

export function supportHints(ctx: UiContext, id: string, region?: State) {
  const state = ctx.construction.state;
  const politics = state.politics?.[id];
  const own = region ? [region] : ctx.world.states.filter((s) => s.controllerId === id);
  const profiles = own.map((s) => regionalProfile(state, s));
  const average = (key: 'risk' | 'factories') =>
    profiles.reduce((sum, p) => sum + p[key], 0) / Math.max(1, profiles.length);
  const factories = average('factories').toFixed(1);
  const risk = average('risk').toFixed(1);
  const unemployment = (state.nations[id]?.unemployment ?? 0).toFixed(1);
  const inflation = (state.economy?.[id]?.inflation ?? 0).toFixed(1);
  const origins = ideologyOrigins(state, id, ctx.world.states);
  const ruler = rulingBloc(state, id);
  const assigned = assignedPeople(state, id).filter((p) => !region || p.stateId === region.id);
  const hints = [
    `산업시설 ${factories}개 · 소요 ${risk}%가 높을수록 지지 성장\n실업 ${unemployment}% · 물가 ${inflation}%는 급진 지지 요인`,
    `산업시설 ${factories}개 · 소요 ${risk}%가 낮은 지역에서 지지 성장`,
    '기본 지지 성장 · 발원지 인접 지역에서 지지 성장',
    `발원지에 가까울수록 지지가 빠르게 성장\n실업 ${unemployment}% · 물가 ${inflation}%는 급진 지지 요인`,
  ];
  return hints.map((hint, i) =>
    [
      hint,
      origins[i] ? `발원지 · ${origins[i]!.name}` : '',
      i === ruler ? `수도 보너스 · 정당성 ${politics?.legitimacy ?? 75}%가 집권당 지지 증가에 반영` : '',
      ...assigned.filter((p) => p.ideology === i).map((p) => `${p.name} · 배치지 지지 성장`),
    ]
      .filter(Boolean)
      .join('\n'),
  );
}

export function bindPieHints() {
  document.addEventListener('pointermove', (event) => {
    const pie = (event.target as Element).closest<HTMLElement>('[data-support-hints]');
    if (!pie) return;
    const r = pie.getBoundingClientRect();
    const angle = Math.atan2(event.clientX - r.left - r.width / 2, r.top + r.height / 2 - event.clientY);
    const ratio = ((angle / (2 * Math.PI) + 1) % 1) * 100;
    const slices = JSON.parse(pie.dataset.supportHints!) as { end: number; hint: string }[];
    const next = slices.find((slice) => ratio < slice.end) ?? slices.at(-1);
    if (next && pie.dataset.hint !== next.hint) pie.dataset.hint = next.hint;
  });
}
