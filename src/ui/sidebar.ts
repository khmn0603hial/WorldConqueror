import type { UiContext } from './context';
import { playing } from './context';
import { flag } from './nation';
import { $ } from './dom';
import { icon, escape } from './icons';
import { constructionPanel, refreshConstructionPanel } from './construction-panel';

export function renderSidebar(ctx: UiContext) {
  const { ui, index } = ctx;
  const country = index.countries.get(ui.game.playerCountryId ?? ui.candidate)!;
  $('#left-heading').innerHTML = playing(ctx)
    ? `
    <div class="panel-heading"><span class="eyebrow">YOUR NATION</span><button class="text-button" id="change-country">국가 변경</button></div>
    <div class="player-name">${flag(country)}<div><h1>${country.name}</h1><span class="muted">플레이어 국가</span></div></div>`
    : `
    <span class="eyebrow">A WORLD OF POSSIBILITIES</span>
    <h1>당신의 국가를<br>선택하세요<span class="gold">.</span></h1>
    <p class="intro">1930년, 변화의 기로에 선 세계.<br>어느 국가의 지도를 펼치겠습니까?</p>`;
  const search = `<label class="search-box">${icon('search')}<input id="search" type="search"
    aria-label="${playing(ctx) ? '영토 검색' : '국가 검색'}" placeholder="${playing(ctx) ? '주·도시 이름 검색' : '국가 검색…'}"
    value="${escape(ui.search)}"></label>`;
  $('#left-tools').innerHTML = playing(ctx)
    ? `
    <div class="binder-heading">${ui.tab === 'construction' ? '건설' : '지역 정보'}</div>`
    : `${search}
    <div class="list-caption"><span>플레이 가능한 국가</span><label class="region-filter">
      <select id="region" aria-label="대륙별 국가 필터">
        ${['전체', '유럽', '아시아', '아메리카', '아프리카', '오세아니아']
          .map((region) => `<option ${ui.region === region ? 'selected' : ''}>${region}</option>`)
          .join('')}
      </select>${icon('chevron')}</label></div>`;
  $('#left-footer').innerHTML = playing(ctx)
    ? `
    <div class="stage-note">${icon('layers')}<p>프로빈스 단위 건설<small>건설 탭에서 청사진을 선택하세요.</small></p></div>`
    : `
    <div class="selection-hint">${icon('globe')}지도 위의 국가를 직접 선택할 수도 있습니다.</div>
    ${ui.saved ? `<button class="resume-button" id="resume">${index.countries.get(ui.saved.playerCountryId!)!.name} 이어서 보기</button>` : ''}`;
  renderList(ctx);
}
export function renderList(ctx: UiContext) {
  const { ui, index } = ctx,
    query = ui.search.trim().toLocaleLowerCase();
  const list = $('#territory-list');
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
