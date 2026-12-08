import { refreshRail } from './supply';
import { feeCost } from '../engine/treasury';
import { constructionCashBlocked } from '../engine/economic-crises';
import { updateMarkup } from './update-markup';
import { economyAllocation } from '../engine/economy';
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
    <header class="construction-book-header">${icon('city')}<b>건설</b><small id="available-factories" title="보유 민간공장"></small><button data-start-rail class="rail-construction-button">▰ 철도 건설</button></header>
    <div id="rail-panel" hidden></div>
    <div class="scroll-region construction-document-region">
      <div id="construction-document" class="rail-viewport">
        <div id="construction-inspector"></div>
        <section class="construction-totals"><h3>국가 건설 현황</h3><div id="construction-summary"></div></section>
        <button id="toggle-building-catalog" class="secondary" aria-controls="construction-catalog-popout" aria-expanded="false">${icon('city')} 건설 종류 <span aria-hidden="true">›</span></button>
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
  refreshRail(ctx);
  const store = ctx.construction,
    nationId = store.nationId!,
    effects = nationalEffects(store.state, nationId);
  $('#available-factories').textContent = constructionCashBlocked(store.state, nationId)
    ? '국고 부족 · 공사 중단'
    : `⚙ ${economyAllocation(store.state, store.context, nationId).available}`;
  $('#construction-summary').innerHTML =
    `<dl class="construction-stats"><div><dt>⚙ 민간공장</dt><dd>${store.state.nations[nationId]?.buildingCounts.CIVILIAN_COMPLEX ?? 0}개</dd></div><div><dt>▣ 철강</dt><dd>${effects.steel.toFixed(0)}</dd></div></dl>`;
  const selected = ctx.ui.provinceId ? store.context.profiles.get(ctx.ui.provinceId) : null;
  const inspector = $('#construction-inspector');
  const key = JSON.stringify([
    ctx.ui.provinceId,
    store.state.nextId,
    store.placement,
    store.nationId,
    store.state.resources?.nations[nationId]?.law,
    store.state.research?.[nationId]?.completed,
  ]);
  if (inspector.dataset.key !== key) {
    inspector.dataset.key = key;
    inspector.innerHTML = selected
      ? provinceCard(ctx, selected.id)
      : '<p class="select-province-hint">지도에서 선택</p>';
  }
  const catalog = $('#building-catalog');
  const price = feeCost(store.state, nationId, 'construction').toFixed(1);
  const catalogKey = JSON.stringify([store.placement, price]);
  if (catalog.dataset.key !== catalogKey) {
    catalog.dataset.key = catalogKey;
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
        data-build="${building.id}" aria-pressed="${store.placement === building.id}" title="${building.name} · ${building.costIC} IC · ${building.effect} · 예약 화폐 ${price}" aria-label="${building.name}" style="--building-color:${BUILDING_VISUALS[building.id].color}">
        <span class="round-building-icon">${buildingIcon(building.id)}</span><b>${BUILDING_VISUALS[building.id].short}</b><span>${building.costIC} IC</span>
      </button>`,
        )
        .join('')}`,
      )
      .join('');
  }
  updateMarkup($('#construction-queue'), constructionQueue(ctx));
}
