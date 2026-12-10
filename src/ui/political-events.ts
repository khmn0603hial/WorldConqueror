import { RESOURCE_VISUALS } from '../data/resources';
import { autoScheduled, scheduleAutoAnswers } from './auto-resolution';
import { hasAutoPreference, autoNewsControl } from './newspaper-auto';
import { bindNewspaperDrag, raiseNewspaper } from './newspaper-drag';
import { weeklyBriefs } from '../data/weekly-events';
import { characters } from '../data/characters';
import { isWeeklyEvent } from '../types/weekly-events';
import { newspaperChoices, renderNewspaperChoices } from './newspaper-choices';
import { factorySaleCandidates } from '../engine/factory-sale';
import { alertLabels } from './alert-labels';
import { eventState } from '../engine/coalitions';
import { initialPolitics, parties, resolveGovernmentEvent } from '../engine/politics';
import { feeCost } from '../engine/treasury';
import { EVENT_LIFETIME, isChoiceEvent, isCrisisEvent } from '../types/political-events';
import type { PoliticalEvent } from '../types/political-events';
import type { UiContext } from './context';
import { escape, icon } from './icons';
import { updateMarkup } from './update-markup';
const headlines = {
  accepted: '연정 협상 타결',
  rejected: '연정 제안 거부',
  withdrawn: '연정 결렬',
  election: '총선 특별판',
  ai_vote: '야당 발의안에 대한 집권당 표결',
  factory_sale: '공장 매각 처분',
  faction_entry: '세력 공동 참전',
  subject_call: '괴뢰국의 참전 요청',
  french_settlement: '프랑스 항복과 휴전 조건',
  exile_request: '런던 망명정부 요청',
  poland_partitioned: '폴란드 분할',
  import_stopped: '자원 수입 중단',
  person_lost: '소요 현장에서 인물 사망',
  arrears: '공사대금 체불',
  food_crisis: '도시 식량난',
  strike: '산업지대 총파업',
};
const headline = (kind: PoliticalEvent['kind']) =>
  isWeeklyEvent(kind) ? weeklyBriefs[kind].title : headlines[kind];
let newsSession = -1;
let pausedForNews = false;
const pausedNews = new Set<number>();
function details(event: PoliticalEvent) {
  if (event.kind === 'factory_sale') return ['통과 비용이 부족해 법안이 폐기됐다.', ''];
  const name = event.party === undefined ? '' : parties[event.party];
  if (event.kind === 'ai_vote')
    return [
      `${name}의 「${event.billName ?? '법안'}」이 의회 심의에 들어갔다.`,
      '집권당 표를 지시할 수 있다. 무시하거나 답변하지 않으면 반대로 집계된다. 발의 비용은 없으며 통과할 때 법안 비용이 든다.',
    ];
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
    '',
  ];
}
function crisisCopy(event: PoliticalEvent, region?: string) {
  if (event.kind === 'arrears') return '공사 운영비가 7일 연속 부족해 현장이 멈췄다.';
  if (event.kind === 'food_crisis') return '쓸 수 있는 식량이 10일분 미만인 상태가 5일간 이어졌다.';
  return `${region ?? '산업 지역'}에서 7일간 누적된 긴장이 총파업으로 이어졌다.`;
}
function autoPreferencesPanel(id: string) {
  const kinds = Object.keys({ ...headlines, ...weeklyBriefs }) as PoliticalEvent['kind'][];
  const rows = kinds.flatMap((kind) => {
    if (!isChoiceEvent(kind) || !hasAutoPreference(id, kind)) return [];
    const choices = newspaperChoices({ kind, id: 0, created: 0, expires: 0 }, 0, 0, true);
    if (!choices) return [];
    return [
      `<div><b>${escape(headline(kind))}</b>${autoNewsControl(id, kind, choices[0].label, choices[1]?.label)}</div>`,
    ];
  });
  return `<section id="auto-news-settings"><h3>자동 응답 설정</h3>${rows.length ? rows.join('') : '<p>자동 응답으로 설정한 이벤트 없음</p>'}</section>`;
}

export function automaticNewsAlerts(ctx: UiContext, id: string) {
  const store = ctx.construction;
  const politics = store.state.politics?.[id];
  const seen = ctx.ui.autoNewsSeen;
  const shown = seen?.session === store.session && seen.nation === id ? seen.id : 0;
  return politics
    ? eventState(politics).history.flatMap((event) => {
        if (!event.automatic || event.id <= shown) return [];
        const choices = newspaperChoices(event, 0, 0, true);
        const choice = choices?.[event.status === 'yes' ? 0 : 1];
        return choice ? [{ id: event.id, text: `${headline(event.kind)} · ${choice.label}` }] : [];
      })
    : [];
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
  return `<h2>${icon('book')} 이벤트 기록</h2>${autoPreferencesPanel(id)}${
    entries.length
      ? [...entries]
          .reverse()
          .map(
            (e) =>
              `<p id="news-history-event-${e.id}"><button data-read-event="${e.id}">${headline(e.kind)}</button>${e.automatic ? ' · 자동 처리' : ''} · ${Math.floor(e.created / 4) + 1}일차${e.status ? '' : ' · 미처리'}</p>`,
          )
          .join('')
      : ignored
        ? ''
        : '<p>기록된 이벤트 없음</p>'
  }${ignored ? '<h3>무시한 알림</h3>' + ignored : ''}`;
}
export function refreshNewspaper(ctx: UiContext) {
  const root = document.querySelector<HTMLElement>('#newspaper-windows');
  const id = ctx.construction.nationId;
  if (!root) return;
  const events = id
    ? eventState(ctx.construction.state.politics?.[id] ?? initialPolitics(id)).history
    : [];
  const store = ctx.construction;
  if (id) scheduleAutoAnswers(ctx, id, events);
  const visible = events.filter((e) => !e.status || ctx.ui.readEvents?.includes(e.id));
  const current = new Map(
    Array.from(root.children, (card) => [
      (card as HTMLElement).dataset.eventWindow,
      card as HTMLElement,
    ]),
  );
  root.hidden = visible.length === 0;
  visible.forEach((event, index) => {
    const key = `${ctx.construction.session}:${event.id}:${event.created}`;
    const previous = current.get(key);
    const card = previous ?? document.createElement('section');
    current.delete(key);
    card.className = card.classList.contains('dragging')
      ? 'political-newspaper dragging'
      : 'political-newspaper';
    card.dataset.eventWindow = key;
    card.setAttribute('aria-labelledby', `newspaper-title-${event.id}`);
    renderNewspaper(ctx, card, event, id!);
    if (!previous) {
      root.append(card);
      bindNewspaperDrag(card, (index % 7) * 27);
    }
  });
  for (const old of current.values()) old.remove();
  const session = store.session;
  if (newsSession !== session) {
    newsSession = session;
    pausedNews.clear();
    pausedForNews = false;
  }
  if (store.running) pausedForNews = false;
  const pending = events.filter((event) => !event.status && isChoiceEvent(event.kind));
  if (pausedForNews && !pending.length) {
    pausedForNews = false;
    queueMicrotask(() => {
      if (store.session === session && store.nationId === id && !store.running && !document.hidden)
        store.toggle();
    });
  }
  const urgent = pending.filter((event) => !pausedNews.has(event.id) && !autoScheduled.has(event));
  const last = urgent.at(-1);
  if (!last) return;
  for (const event of urgent) pausedNews.add(event.id);
  const front = Array.from(root.children).find(
    (card): card is HTMLElement =>
      (card as HTMLElement).dataset.eventWindow === `${session}:${last.id}:${last.created}`,
  );
  if (front) raiseNewspaper(front);
  queueMicrotask(() => {
    if (store.session === session && store.nationId === id && store.running) {
      pausedForNews = true;
      store.pause();
    }
  });
}

function renderNewspaper(ctx: UiContext, root: HTMLElement, event: PoliticalEvent, id: string) {
  const state = ctx.construction.state;
  const reliefCost = id ? feeCost(state, id, 'crisisRelief') : 0;
  const electionCost = id ? feeCost(state, id, 'politicalAction') : 0;
  const region = event.crisis?.stateId ? ctx.index.states.get(event.crisis.stateId)?.name : undefined;
  const brief = isWeeklyEvent(event.kind) ? weeklyBriefs[event.kind] : undefined;
  const person = id ? characters(id, true).find((p) => p.id === event.crisis?.personId) : undefined;
  const countryName = (id?: string) => ctx.index.countries.get(id ?? '')?.name ?? id ?? '';
  const [body, effect] =
    event.kind === 'french_settlement'
      ? ['프랑스가 항복했다. 독일 정부가 휴전과 영토 처리를 결정한다.', '']
      : event.kind === 'exile_request'
        ? [`${countryName(event.billName)} 정부가 런던에 망명 거점을 요청했다.`, '']
        : event.kind === 'poland_partitioned'
          ? ['독소 조약에 따라 폴란드 동부는 소련, 서부는 독일에 편입됐다.', '두 나라와 강제 종전.']
          : event.kind === 'faction_entry'
            ? [`${countryName(event.billName)}와의 전쟁에 세력 협약에 따라 자동 참전했습니다.`, '']
            : event.kind === 'subject_call'
              ? [
                  `${countryName(event.warCall?.child)}이(가) ${countryName(event.warCall?.opponent)}와(과) 전쟁에 들어가 종주국에 지원을 요청했다.`,
                  '',
                ]
              : brief
                ? [brief.copy, '']
                : event.kind === 'person_lost'
                  ? [
                      `${person?.name ?? '배치된 인물'}이 ${region ?? '배치 지역'}의 소요에 휘말려 사망했다.`,
                      '임명 명부에서 제거됐다.',
                    ]
                  : isCrisisEvent(event.kind)
                    ? [crisisCopy(event, region), '']
                    : event.kind === 'import_stopped'
                      ? [
                          `${ctx.index.countries.get(event.crisis?.exporterId ?? '')?.name ?? '수출국'}의 ${event.crisis?.resource ? RESOURCE_VISUALS[event.crisis.resource].name : '자원'} 공급이 바닥나 수입 계약이 종료됐다.`,
                          '이 계약에 배정했던 민간공장과 수송선이 반환됐다.',
                        ]
                      : details(event);
  const remaining = Math.max(0, Math.ceil((event.expires - ctx.construction.state.tick) / 4));
  const status = event.status === 'yes' ? '예' : event.status === 'no' ? '아니오' : '확인';
  const treasury = id ? (ctx.construction.state.resources?.nations[id]?.treasury ?? Infinity) : 0;
  const canSell =
    event.kind === 'factory_sale' && !event.status
      ? factorySaleCandidates(state, ctx.construction.context, id).length > 0
      : true;
  const choices = newspaperChoices(event, reliefCost, electionCost, canSell);
  const selected =
    event.status === 'yes' ? choices?.[0] : event.status === 'no' ? choices?.[1] : undefined;
  const result = selected ? `${selected.label} · ${selected.effect.replaceAll('\n', ' · ')}` : effect;
  const controls = event.status
    ? `<button data-event-close>닫기</button>`
    : choices
      ? renderNewspaperChoices(choices, treasury)
      : `<button data-event-answer="acknowledged">${event.kind === 'rejected' ? '아, 젠장!' : event.kind === 'accepted' ? '좋아!' : '알겠다'}</button>`;
  updateMarkup(
    root,
    `<div class="newspaper-masthead">${brief || event.kind === 'ai_vote' ? '긴급 전신 결재' : 'The World Dispatch'}</div><p class="newspaper-date">제 ${event.id}호 · ${Math.floor(event.created / 4) + 1}일차 · ${isChoiceEvent(event.kind) ? '선택' : '공고'}</p>
    <h2 id="newspaper-title-${event.id}">${headline(event.kind)}</h2><p>${escape(body)}</p>${result ? `<p class="newspaper-effect">${escape(result)}</p>` : ''}
    <p>${event.status ? `처리 결과 · ${status}` : `남은 기간 ${remaining}일`}</p><div class="newspaper-actions" data-current-event="${event.id}">${controls}${!event.status && choices && event.kind !== 'subject_call' ? autoNewsControl(id, event.kind, choices[0].label, choices[1]?.label) : ''} </div>`,
  );
}

export function handleNewspaperAction(ctx: UiContext, button: HTMLButtonElement) {
  const data = button.dataset,
    store = ctx.construction;
  const event = Number(button.closest<HTMLElement>('[data-current-event]')?.dataset.currentEvent);
  if (data.readEvent) {
    const id = Number(data.readEvent);
    ctx.ui.readEvents = [...new Set([...(ctx.ui.readEvents ?? []), id])];
    refreshNewspaper(ctx);
    const card = document
      .querySelector<HTMLElement>(`.political-newspaper [data-current-event="${id}"]`)
      ?.closest<HTMLElement>('.political-newspaper');
    if (card) raiseNewspaper(card);
    return true;
  }
  if ('eventClose' in data) {
    ctx.ui.readEvents = ctx.ui.readEvents?.filter((id) => id !== event);
    refreshNewspaper(ctx);
    return true;
  }
  const answer = data.eventAnswer;
  if (store.nationId && (answer === 'yes' || answer === 'no' || answer === 'acknowledged')) {
    const nation = store.nationId;
    ctx.ui.readEvents = ctx.ui.readEvents?.filter((id) => id !== event);
    store.editGovernment(
      (s) => resolveGovernmentEvent(s, nation, event, answer, store.context),
      'event',
    );
    return true;
  }
  return false;
}
