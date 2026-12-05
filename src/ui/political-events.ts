import { alertLabels } from './alert-labels';
import { eventState } from '../engine/coalitions';
import { initialPolitics, parties, resolveGovernmentEvent } from '../engine/politics';
import { fees } from '../engine/treasury';
import { EVENT_LIFETIME } from '../types/political-events';
import type { PoliticalEvent } from '../types/political-events';
import type { UiContext } from './context';
import { escape, icon } from './icons';
import { updateMarkup } from './update-markup';
const headlines = {
  accepted: '연정 협상 타결',
  rejected: '연정 제안 거부',
  withdrawn: '연정 결렬',
  election: '총선 특별판',
};
function details(event: PoliticalEvent) {
  const name = event.party === undefined ? '' : parties[event.party];
  if (event.kind === 'accepted')
    return [`${name}이(가) 연정 참여를 수락했다.`, '효과 · 연정 의석 확보, 해당 정당과 관계 +1'];
  if (event.kind === 'rejected') {
    const refusal = event.refusal;
    const reason = refusal
      ? `정당 관계 ${refusal.affinity.toFixed(1)}점, 법안 성향 ${refusal.preference}점으로 승낙 기준 1점에 미달했다.`
      : '당시 협상 점수가 기록되어 있지 않다.';
    return [
      `${name}이(가) 연정 제안을 거절했다. ${reason}`,
      refusal ? `정당성 ${refusal.legitimacyLoss.toFixed(1)}점 하락` : '당시 정당성 변화량 기록 없음',
    ];
  }
  if (event.kind === 'withdrawn') return [`${name}이(가) 연정에서 이탈했다.`, '효과 · 7일 뒤 조기 총선'];
  return [
    '총선 결과에 따라 의석이 재편됐다. 새 의회와의 협력을 알리는 대국민 성명을 발표할 수 있다.',
    `예 · ¤${fees.politicalAction}, 정치력 최대 5 · 정당성 +3. 만료 시 국고가 충분하면 자동 승인.`,
  ];
}
export function historyPanel(ctx: UiContext, id: string) {
  const politics = ctx.construction.state.politics?.[id] ?? initialPolitics(id);
  const entries = eventState(politics).history;
  const ignored = (politics.ignoredAlerts ?? [])
    .filter((alert) => ctx.construction.state.tick - alert.tick < EVENT_LIFETIME)
    .reverse()
    .map(
      ({ kind, tick, resolved }) =>
        `<p>${alertLabels[kind]} · ${Math.floor(tick / 4) + 1}일차 · ${resolved ? '해결' : '무시'}</p>`,
    )
    .join('');
  return `<h2>${icon('book')} 이벤트 기록</h2>${
    entries.length
      ? [...entries]
          .reverse()
          .map(
            (e) =>
              `<p><button data-read-event="${e.id}">${headlines[e.kind]}</button> · ${Math.floor(e.created / 4) + 1}일차${e.status ? '' : ' · 미처리'}</p>`,
          )
          .join('')
      : ignored
        ? ''
        : '<p>기록된 이벤트 없음</p>'
  }${ignored ? '<h3>무시한 알림</h3>' + ignored : ''}`;
}
export function refreshNewspaper(ctx: UiContext) {
  const root = document.querySelector<HTMLElement>('#political-newspaper'),
    id = ctx.construction.nationId;
  if (!root) return;
  const events = id
    ? eventState(ctx.construction.state.politics?.[id] ?? initialPolitics(id)).history
    : [];
  const selected = events.find((e) => e.id === ctx.ui.readEvent);
  const event = selected ?? events.find((e) => !e.status);
  root.hidden = !event;
  if (!event) return;
  const [body, effect] = details(event);
  const remaining = Math.max(0, Math.ceil((event.expires - ctx.construction.state.tick) / 4));
  const status = event.status === 'yes' ? '예' : event.status === 'no' ? '아니오' : '확인';
  const treasury = id ? (ctx.construction.state.resources?.nations[id]?.treasury ?? Infinity) : 0;
  const controls = event.status
    ? `<button data-event-close>닫기</button>`
    : event.kind === 'election'
      ? `<button data-event-answer="yes" ${treasury < fees.politicalAction ? 'disabled' : ''}>예 · ¤${fees.politicalAction}</button><button data-event-answer="no">아니오</button>`
      : `<button data-event-answer="acknowledged">${event.kind === 'rejected' ? '아, 젠장!' : event.kind === 'accepted' ? '좋아!' : '알겠다'}</button>`;
  updateMarkup(
    root,
    `<div class="newspaper-masthead">The World Dispatch</div><p class="newspaper-date">제 ${event.id}호 · ${Math.floor(event.created / 4) + 1}일차 · ${event.kind === 'election' ? '선택' : '공고'}</p>
    <h2 id="newspaper-title">${headlines[event.kind]}</h2><p>${escape(body)}</p><p class="newspaper-effect">${escape(effect)}</p>
    <p>${event.status ? `처리 결과 · ${status}` : `남은 기간 ${remaining}일`}</p><div class="newspaper-actions" data-current-event="${event.id}">${controls}</div>`,
  );
}

export function handleNewspaperAction(ctx: UiContext, button: HTMLButtonElement) {
  const data = button.dataset,
    store = ctx.construction;
  if (data.readEvent) {
    ctx.ui.readEvent = Number(data.readEvent);
    refreshNewspaper(ctx);
  }
  if ('eventClose' in data) {
    ctx.ui.readEvent = undefined;
    refreshNewspaper(ctx);
  }
  const answer = data.eventAnswer;
  const handled = !!data.readEvent || 'eventClose' in data || !!answer;
  if (store.nationId && (answer === 'yes' || answer === 'no' || answer === 'acknowledged')) {
    const nation = store.nationId,
      event = Number(button.closest<HTMLElement>('[data-current-event]')?.dataset.currentEvent);
    ctx.ui.readEvent = undefined;
    store.editGovernment((s) => resolveGovernmentEvent(s, nation, event, answer));
  }
  return handled;
}
