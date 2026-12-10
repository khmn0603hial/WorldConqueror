import { historicalCountryName } from '../engine/german-focus-bonuses';
import { subjectName } from '../data/subjects';
import { refreshOffice } from './office-dossiers';
import { resourcesDossier, refreshResourcesDossier } from './resources-dossier';
import type { UiContext } from './context';
import { isOfficeTab, playing } from './context';
import { flag } from './nation';
import { $ } from './dom';
import { icon, escape } from './icons';
import { refreshNationalStatus } from './national-status';
import { constructionPanel, refreshConstructionPanel } from './construction-panel';
import { launchYears } from './scenario-launch';

export function renderSidebar(ctx: UiContext) {
  const { ui, index } = ctx;
  const country = index.countries.get(ui.game.playerCountryId ?? ui.candidate)!;
  $('#left-heading').innerHTML = playing(ctx)
    ? `
    <div class="panel-heading"><span class="eyebrow">YOUR NATION</span><div class="panel-heading-actions"><button id="close-left-panel" class="icon-button small" aria-label="왼쪽 패널 닫기">${icon('close')}</button></div></div>
    <div class="player-name">${flag(country, false, ctx.construction.state)}<div><h1>${subjectName(country.id, (id) => historicalCountryName(ctx.construction.state, id, ctx.index.countries.get(id)?.name ?? id), ctx.construction.state.army)}</h1><span class="muted">플레이어 국가</span></div></div>`
    : `
    <h1>국가 선택</h1>`;
  const search = `<label class="search-box">${icon('search')}<input id="search" type="search"
    aria-label="${playing(ctx) ? '영토 검색' : '국가 검색'}" placeholder="${playing(ctx) ? '주·도시 이름 검색' : '국가 검색…'}"
    value="${escape(ui.search)}"></label>`;
  $('#left-tools').innerHTML = playing(ctx)
    ? `
    <div class="binder-heading">${({ construction: '건설', resources: '자원 · 무역', economy: '경제', politics: '정치', nation: '국가', production: '생산', warehouse: '비축물', characters: '인물', army: '사단', research: '연구', diplomacy: '외교', factions: '세력', occupation: '점령지', focus: '국가중점' } as Partial<Record<typeof ui.tab, string>>)[ui.tab] ?? '지역 정보'}</div>`
    : `${search}
    <div class="list-caption"><span>플레이 가능한 국가</span><label class="region-filter">
      <select id="region" aria-label="대륙별 국가 필터">
        ${['전체', '유럽', '아시아', '아메리카', '아프리카', '오세아니아']
          .map((region) => `<option ${ui.region === region ? 'selected' : ''}>${region}</option>`)
          .join('')}
      </select>${icon('chevron')}</label></div>`;
  $('#left-footer').innerHTML = '';
  renderLaunch(ctx);
  renderList(ctx);
}
export function renderList(ctx: UiContext) {
  const { ui, index } = ctx,
    query = ui.search.trim().toLocaleLowerCase();
  const list = $('#territory-list');
  if (playing(ctx) && isOfficeTab(ui.tab)) {
    if (list.dataset.office !== ui.tab || !$('#office-dossier'))
      list.innerHTML = '<section id="office-dossier" class="resources-dossier"></section>';
    list.dataset.office = ui.tab;
    refreshOffice(ctx);
    return;
  }
  if (playing(ctx) && ui.tab === 'resources') {
    if (!$('#resources-panel')) list.innerHTML = resourcesDossier();
    refreshResourcesDossier(ctx);
    return;
  }
  if (playing(ctx) && ui.tab === 'construction') {
    if (!$('#construction-panel')) list.innerHTML = constructionPanel();
    refreshConstructionPanel(ctx);
    return;
  }
  if (!playing(ctx)) {
    const countries = index.playable.filter(
      (c) =>
        (ui.region === '전체' || c.region === ui.region) &&
        `${c.name} ${c.fullName} ${c.id}`.toLocaleLowerCase().includes(query),
    );
    list.innerHTML =
      countries
        .map(
          (c) => `
      <button class="country-row ${ui.candidate === c.id ? 'selected' : ''}" data-country="${c.id}" aria-pressed="${ui.candidate === c.id}">
        ${flag(c)}<span class="country-text"><b>${c.name}</b><small>${c.region} · ${c.ownedStateIds.length}개 주</small></span>
        <span class="row-mark">${ui.candidate === c.id ? '✓' : c.id}</span>
      </button>`,
        )
        .join('') || '<div class="empty-state">검색 결과가 없습니다.</div>';
  } else {
    list.innerHTML = '';
  }
}

export function renderLaunch(ctx: UiContext) {
  refreshNationalStatus(ctx);
  const root = $('#scenario-launch');
  root.hidden = playing(ctx);
  if (playing(ctx)) return;
  const country = ctx.index.countries.get(ctx.ui.candidate)!;
  const progress = ctx.ui.scenarioProgress;
  const busy = progress !== undefined ? 'disabled' : '';
  root.innerHTML = `<div class="launch-nation">${flag(country)}<b>${country.name}</b></div>${launchYears(ctx.ui)}<button class="primary" id="start-country" ${busy}>▶ 새 게임 시작</button>${progress !== undefined ? `<p id="scenario-progress" role="status">AI 진행 결과 준비 중 · ${progress}%</p>` : ''}${ctx.ui.saved ? `<button class="resume-button" id="resume" ${busy}>↩ ${ctx.index.countries.get(ctx.ui.saved.playerCountryId!)!.name} 이어하기</button>` : ''}`;
}
