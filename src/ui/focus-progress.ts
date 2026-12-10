import { focusById } from '../data/german-focuses';
import { germanFocus } from '../engine/german-focus';
import type { ConstructionState } from '../types/construction';
import type { UiContext } from './context';
import { escape, icon } from './icons';

export function focusRemaining(state: ConstructionState, id: string) {
  const node = focusById.get(id);
  const active = germanFocus(state).active;
  if (!node || active?.id !== id) return '';
  const left = Math.max(0, active.finish - state.tick);
  const days = Math.floor(left / 4),
    hours = (left % 4) * 6;
  const text =
    [days ? `${days}일` : '', hours ? `${hours}시간` : ''].filter(Boolean).join(' ') || '0시간';
  return `<div class="focus-countdown"><span>${text} 남음</span><progress aria-label="국가중점 남은 시간" max="${node.days * 4}" value="${left}"></progress></div>`;
}

export function germanFocusProgress(ctx: UiContext) {
  const state = ctx.construction.state;
  const active = germanFocus(state).active;
  const node = active && focusById.get(active.id);
  if (!node) return '<p>진행 중인 중점 없음</p>';
  const title =
    ctx.construction.nationId === 'GER'
      ? `<button data-german-focus="${node.id}">${icon('target')} ${escape(node.name)}</button>`
      : `<b>${escape(node.name)}</b>`;
  return `<div class="focus-progress">${title}${focusRemaining(state, node.id)}</div>`;
}
