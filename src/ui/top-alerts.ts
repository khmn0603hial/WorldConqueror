import { automaticNewsAlerts } from './political-events';
import { setConstructionCatalog } from './construction-catalog';
import { nationResearch, researchName, researchProject } from '../engine/research';
import { characters } from '../data/characters';
import { assignedPeople, canPlaceInState } from '../engine/characters';
import { RESOURCE_TYPES, RESOURCE_VISUALS } from '../data/resources';
import { emptyProduction, productionPlan } from '../engine/production';
import { maintenancePerDay } from '../engine/treasury';
import { initialPolitics } from '../engine/politics';
import type { AlertKind } from '../types/political-events';
import type { AtlasApp } from '../app';
import { alertLabels } from './alert-labels';
import { buildingIcon } from './building-visuals';
import type { UiContext, UiState } from './context';
import { escape, icon } from './icons';
import { updateMarkup } from './update-markup';
import { germanFocuses } from '../data/german-focuses';
import { germanFocus, germanFocusLock } from '../engine/german-focus';
import { gameYear } from '../engine/research';

const destinations: Record<AlertKind, [UiState['tab'], string]> = {
  construction: ['construction', '.construction-catalog-box'],
  production: ['production', '.equipment-picker'],
  naval: ['production', '[data-pick-equipment="CONVOY"]'],
  resources: ['resources', '#resource-ledger'],
  economy: ['economy', '#economy-laws'],
  party: ['politics', '#party-proposals'],
  appointment: ['characters', '#character-view'],
  research_idle: ['research', '#research-slots'],
  research_done: ['research', '#research-slots'],
  focus_idle: ['focus', '[data-open-focus]'],
};
const symbols: Record<AlertKind, string> = {
  construction: icon('city'),
  production: buildingIcon('MILITARY_ARSENAL'),
  naval: icon('anchor'),
  resources: icon('resources'),
  economy: icon('currency'),
  party: icon('book'),
  appointment: icon('person'),
  research_idle: icon('research'),
  research_done: icon('research'),
  focus_idle: icon('flag'),
};

export function refreshTopAlerts(ctx: UiContext) {
  const root = document.querySelector<HTMLElement>('#top-alerts')!;
  const store = ctx.construction;
  const id = store.nationId;
  if (!id) {
    root.hidden = true;
    return;
  }
  const state = store.state;
  const game = store.resourceGame;
  const nation = game.resources.nations[id];
  if (!nation) {
    root.hidden = true;
    return;
  }
  const politics = state.politics?.[id];
  const plan = productionPlan(id, game, state.production ?? emptyProduction());
  const funded = nation.treasury + 1e-9 >= maintenancePerDay(state, id) / 4;
  const active = funded ? plan.lines.filter(({ daily }) => daily > 0) : [];
  const shortages = RESOURCE_TYPES.filter((key) => plan.ledger[key].net < (plan.demand[key] ?? 0));
  const conditions = new Map<AlertKind, string>();
  if (!state.queue.some((job) => job.nationId === id && job.operation !== 'demolish'))
    conditions.set('construction', '');
  if (!active.some(({ line }) => line.equipmentType !== 'CONVOY')) conditions.set('production', '');
  if (!active.some(({ line }) => line.equipmentType === 'CONVOY')) conditions.set('naval', '');
  if (shortages.length)
    conditions.set('resources', shortages.map((key) => RESOURCE_VISUALS[key].name).join(' · '));
  if (
    (!state.economy?.[id] || state.economy[id].law === 'DEPRESSION') &&
    politics?.bill?.category !== 'economy'
  )
    conditions.set('economy', '현재 경제법과 변경 조건을 확인');
  if (politics?.bill?.sponsor !== undefined)
    conditions.set('party', '의회에서 정당별 찬반과 남은 심의 기간 확인');
  const unassigned = characters(id).filter(
    (person) =>
      !politics?.appointments?.some((entry) => entry.id === person.id && (entry.dead || entry.stateId)),
  ).length;
  if (
    unassigned &&
    !assignedPeople(state, id).length &&
    ctx.world.states.some((region) => canPlaceInState(id, region))
  )
    conditions.set('appointment', `미배치 인물 ${unassigned}명 · 임명 탭 열기`);
  const research = nationResearch(state, id);
  const emptySlots = research.slots.filter((slot) => !slot).length;
  if (emptySlots) conditions.set('research_idle', `빈 연구 슬롯 ${emptySlots}칸`);
  const last = research.lastCompleted;
  const project = last && researchProject(last.id);
  const completedKey = last && `${store.session}:${last.id}:${last.tick}`;
  if (ctx.ui.tab === 'research') ctx.ui.researchSeen = completedKey;
  if (project && completedKey !== ctx.ui.researchSeen)
    conditions.set('research_done', researchName(project, id));
  if (
    id === 'GER' &&
    !germanFocus(state).active &&
    ((germanFocus(state).branch === undefined && gameYear(state.tick) >= 1933) ||
      germanFocuses.some((node) => !germanFocusLock(state, node.id, store.context)))
  )
    conditions.set('focus_idle', '국가중점 계통도 열기');
  const ignored = politics?.ignoredAlerts ?? [];
  if (ignored.some((entry) => !entry.resolved && !conditions.has(entry.kind))) {
    queueMicrotask(() => {
      if (store.state !== state || store.nationId !== id) return;
      store.editGovernment((current) => ({
        ...current,
        politics: {
          ...current.politics,
          [id]: {
            ...politics!,
            ignoredAlerts: ignored.map((entry) =>
              !entry.resolved && !conditions.has(entry.kind)
                ? { ...entry, resolved: true as const }
                : entry,
            ),
          },
        },
      }));
    });
  }
  const visible = [...conditions].filter(
    ([kind]) => !ignored.some((entry) => entry.kind === kind && !entry.resolved),
  );
  const news = automaticNewsAlerts(ctx, id);
  const latest = news.at(-1);
  root.hidden = visible.length === 0 && !latest;
  updateMarkup(
    root,
    visible
      .map(
        ([kind, detail]) =>
          `<button data-top-alert="${kind}" aria-label="${alertLabels[kind]}" data-hint="${escape([alertLabels[kind], detail, '우클릭 · 이벤트 기록으로 이동'].filter(Boolean).join('\n'))}">${symbols[kind]}<b aria-hidden="true">!</b></button>`,
      )
      .join('') +
      (latest
        ? `<button data-auto-news-alert="${latest.id}" aria-label="자동 처리된 이벤트 ${news.length}건" data-hint="${escape(
            news
              .slice(-3)
              .map((item) => item.text)
              .join('\n'),
          )}">${icon('book')}<b aria-hidden="true">${news.length}</b></button>`
        : ''),
  );
}

export function bindTopAlerts(app: AtlasApp) {
  const root = document.querySelector<HTMLElement>('#top-alerts')!;
  root.addEventListener('click', (event) => {
    const automatic = (event.target as Element).closest<HTMLButtonElement>('[data-auto-news-alert]');
    const nation = app.ctx.construction.nationId;
    if (automatic && nation) {
      const id = Number(automatic.dataset.autoNewsAlert);
      app.ctx.ui.autoNewsSeen = { id, session: app.ctx.construction.session, nation };
      app.setTab('events');
      document.querySelector(`#news-history-event-${id}`)?.scrollIntoView({ block: 'nearest' });
      refreshTopAlerts(app.ctx);
      return;
    }
    const kind = (event.target as Element).closest<HTMLButtonElement>('[data-top-alert]')?.dataset
      .topAlert as AlertKind | undefined;
    if (!kind) return;
    const [tab, selector] = destinations[kind];
    if (kind === 'appointment') app.ctx.ui.characterView = 'appointment';
    app.setTab(tab);
    if (kind === 'construction') setConstructionCatalog(true);
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) return;
    if (kind === 'focus_idle') target.click();
    target.scrollIntoView({ block: 'nearest' });
    if (kind === 'naval' || kind === 'production') app.ctx.ui.productionCatalog = 'current';
    for (const highlighted of document.querySelectorAll('.alert-destination'))
      highlighted.classList.remove('alert-destination');
    requestAnimationFrame(() => {
      target.classList.add('alert-destination');
      window.setTimeout(() => target.classList.remove('alert-destination'), 3400);
    });
  });
  root.addEventListener('contextmenu', (event) => {
    const automatic = (event.target as Element).closest<HTMLButtonElement>('[data-auto-news-alert]');
    const nation = app.ctx.construction.nationId;
    if (automatic && nation) {
      event.preventDefault();
      event.stopPropagation();
      app.ctx.ui.autoNewsSeen = {
        id: Number(automatic.dataset.autoNewsAlert),
        session: app.ctx.construction.session,
        nation,
      };
      refreshTopAlerts(app.ctx);
      return;
    }
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-top-alert]');
    const id = app.ctx.construction.nationId;
    if (!button || !id) return;
    event.preventDefault();
    event.stopPropagation();
    const kind = button.dataset.topAlert as AlertKind;
    app.ctx.construction.editGovernment((state) => {
      const p = state.politics?.[id] ?? initialPolitics(id);
      const ignored = p.ignoredAlerts ?? [];
      if (ignored.some((entry) => entry.kind === kind && !entry.resolved)) return state;
      return {
        ...state,
        politics: {
          ...state.politics,
          [id]: {
            ...p,
            ignoredAlerts: [...ignored.slice(-79), { kind, tick: state.tick }],
          },
        },
      };
    });
  });
}
