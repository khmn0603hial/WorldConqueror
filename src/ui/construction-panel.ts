import { scrollRail } from './scroll-rails';
import { icon } from './icons';
import { provinceCard } from './province-card';
import { constructionQueue } from './construction-queue';
import { buildingIcon, BUILDING_VISUALS } from './building-visuals';
import type { UiContext } from './context';
import { $ } from './dom';
import { BUILDING_CATALOG, SLOT_BUILDINGS, WORK_BUILDINGS } from '../data/buildings';
import { nationalEffects } from '../engine/construction/effects';

export const constructionPanel = () => `
  <section id="construction-panel" class="construction-dossier">
    <header class="construction-book-header">${icon('city')}<b>건설</b><small id="available-factories" title="보유 민간공장"></small></header>
    <div class="scroll-region construction-document-region">
      <div id="construction-document" class="rail-viewport">
        <div id="construction-inspector"></div>
        <details class="construction-totals"><summary>국가 건설 현황</summary><div id="construction-summary"></div></details>
        <label class="ic-allocation">건설 IC 배분 <input id="ic-allocation" type="range" min="0" max="100" step="5" value="100"><output id="allocation-value">100%</output></label>
        <section class="construction-catalog-box" aria-label="건물 목록">
          <div class="book-section-title">${icon('city')}<span>건물</span></div>
          <div class="scroll-region catalog-scroll-region"><div id="building-catalog" class="rail-viewport"></div>${scrollRail('building-catalog', '건물 목록 스크롤')}</div>
        </section>
      </div>${scrollRail('construction-document', '건설 문서 스크롤')}
    </div>
    <section class="construction-queue-box" aria-label="건설 진행도">
      <div class="book-section-title">${icon('layers')}<span>건설 진행도</span></div>
      <div class="scroll-region queue-scroll-region"><div id="construction-queue" class="rail-viewport"></div>${scrollRail('construction-queue', '건설 진행도 스크롤')}</div>
    </section>
    <footer class="construction-book-footer"><button id="close-construction" class="book-close" aria-label="건설창 닫기" title="건설창 닫기">${icon('close')}</button></footer>
  </section>`;

export function refreshConstructionPanel(ctx: UiContext) {
  if (!$('#construction-panel') || !ctx.construction.nationId) return;
  const store = ctx.construction,
    nationId = store.nationId!,
    effects = nationalEffects(store.state, nationId);
  $('#available-factories').textContent =
    `⚙ ${store.state.nations[nationId]?.buildingCounts.CIVILIAN_COMPLEX ?? 0}`;
  $('#construction-summary').innerHTML = `
    <dl class="construction-stats"><div><dt>보유 민간공장</dt><dd>${store.state.nations[nationId]?.buildingCounts.CIVILIAN_COMPLEX ?? 0}개</dd></div><div><dt>기본 IC / 6시간</dt><dd>${effects.constructionIC} IC</dd></div>
      <div><dt>환불된 건설력</dt><dd>${effects.creditIC.toFixed(1)} IC</dd></div>
      <div><dt>철강 비축</dt><dd>${effects.steel.toFixed(0)}</dd></div>
      <div><dt>실업률</dt><dd>${effects.unemployment.toFixed(1)}%</dd></div>
      <div><dt>군수 생산 라인</dt><dd>${effects.militaryLines}</dd></div></dl>`;
  $('#allocation-value').textContent = `${store.allocation}%`;
  $<HTMLInputElement>('#ic-allocation').value = String(store.allocation);
  const selected = ctx.ui.provinceId ? store.context.profiles.get(ctx.ui.provinceId) : null;
  const inspector = $('#construction-inspector');
  const key = JSON.stringify([ctx.ui.provinceId, store.state.nextId, store.placement, store.nationId]);
  if (inspector.dataset.key !== key) {
    inspector.dataset.key = key;
    inspector.innerHTML = selected
      ? provinceCard(ctx, selected.id)
      : '<p class="select-province-hint">지도에서 선택</p>';
  }
  const catalog = $('#building-catalog');
  if (catalog.dataset.placement !== (store.placement ?? 'none')) {
    catalog.dataset.placement = store.placement ?? 'none';
    catalog.innerHTML = [
      [SLOT_BUILDINGS, 'A. 산업 단지 · 슬롯 점유'],
      [WORK_BUILDINGS, 'B. 기반·군사 시설'],
    ]
      .map(
        ([list, label]) => `
      <h3 class="catalog-label">${label}</h3>
      ${(list as typeof SLOT_BUILDINGS)
        .map(
          (
            building,
          ) => `<button class="building-blueprint round-blueprint ${store.placement === building.id ? 'selected' : ''}"
        data-build="${building.id}" aria-pressed="${store.placement === building.id}" title="${building.name} · ${building.costIC} IC · ${building.effect}" aria-label="${building.name}" style="--building-color:${BUILDING_VISUALS[building.id].color}">
        <span class="round-building-icon">${buildingIcon(building.id)}</span><b>${BUILDING_VISUALS[building.id].short}</b><span>${building.costIC} IC</span>
      </button>`,
        )
        .join('')}`,
      )
      .join('');
  }
  $('#construction-queue').innerHTML = constructionQueue(ctx);
}
