import type { UiContext } from './context';
import { $ } from './dom';
import { escape } from './icons';
import { BUILDING_CATALOG, SLOT_BUILDINGS, WORK_BUILDINGS } from '../data/buildings';
import { nationalEffects } from '../engine/construction/effects';
import { estimatedTicks } from '../engine/construction/tick';
import { canConstruct } from '../engine/construction/rules';

export const constructionPanel = () => `
  <section id="construction-panel" class="construction-dossier">
    <div class="blueprint-heading"><span class="eyebrow">CONSTRUCTION BUREAU</span><h2>건설 명령서</h2><span class="master-stamp">CONSTRUCTION MASTER</span>
      <p>청사진을 선택한 뒤 자국 프로빈스를 클릭하세요.</p></div>
    <div id="construction-inspector"></div><div id="construction-summary"></div><label class="ic-allocation">건설 IC 배분 <input id="ic-allocation" type="range" min="0" max="100" step="5" value="100"><output id="allocation-value">100%</output></label><div id="building-catalog"></div>
    <div class="section-label"><span>건설 대기열</span><span>국가별 순차 건설</span></div>
    <div id="construction-queue"></div>
  </section>`;

export function refreshConstructionPanel(ctx: UiContext) {
  if (!$('#construction-panel') || !ctx.construction.nationId) return;
  const store = ctx.construction,
    nationId = store.nationId!,
    effects = nationalEffects(store.state, nationId);
  $('#construction-summary').innerHTML = `
    <dl class="construction-stats"><div><dt>건설력 / 6시간</dt><dd>${effects.constructionIC} IC</dd></div>
      <div><dt>환불된 건설력</dt><dd>${effects.creditIC.toFixed(1)} IC</dd></div>
      <div><dt>철강 비축</dt><dd>${effects.steel.toFixed(0)}</dd></div>
      <div><dt>실업률</dt><dd>${effects.unemployment.toFixed(1)}%</dd></div>
      <div><dt>군수 생산 라인</dt><dd>${effects.militaryLines}</dd></div></dl>`;
  $('#allocation-value').textContent = `${store.allocation}%`;
  $<HTMLInputElement>('#ic-allocation').value = String(store.allocation);
  const selected = ctx.ui.provinceId ? store.context.profiles.get(ctx.ui.provinceId) : null;
  $('#construction-inspector').textContent = selected
    ? `${selected.name} · ${selected.urbanTier}`
    : '지도에서 프로빈스를 선택하세요.';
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
          ) => `<button class="building-blueprint ${store.placement === building.id ? 'selected' : ''}"
        data-build="${building.id}" aria-pressed="${store.placement === building.id}" title="${building.effect}">
        <b>${building.name}</b><span>${building.costIC} IC</span>
      </button>`,
        )
        .join('')}`,
      )
      .join('');
  }
  const jobs = store.state.queue.filter((job) => job.nationId === nationId);
  $('#construction-queue').innerHTML =
    jobs
      .map((job, i) => {
        const building = BUILDING_CATALOG[job.buildingType],
          percent = Math.floor((job.investedIC / job.totalCostIC) * 100);
        const allowed = canConstruct(
          store.state,
          store.context,
          nationId,
          job.provinceId,
          job.buildingType,
          false,
        );
        const ticks = estimatedTicks(store.state, store.context, job.id, store.allocation / 100);
        const eta =
          ticks === null
            ? store.allocation === 0
              ? 'IC 배분 0% · 진행 정지'
              : '기반시설·조건 충족 후 진행'
            : `약 ${((ticks * 6) / 24).toFixed(1)}일 후 · 현재 건설력 기준`;
        return `<article class="construction-job" data-job="${job.id}">
      <button class="queue-location" data-province-focus="${job.provinceId}">${escape(ctx.index.provinces.get(job.provinceId)!.name)}</button>
      <b>${building.name}</b><progress max="100" value="${percent}" aria-label="${building.name} 진행률"></progress>
      <small>${percent}% · ${job.investedIC.toFixed(1)} / ${job.totalCostIC} IC</small>
      <small>${eta}</small>${!allowed.ok ? `<p class="construction-warning">${escape(allowed.reason!)}</p>` : ''}
      <div class="queue-actions"><button data-queue-up="${job.id}" aria-label="대기열 위로" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button data-queue-down="${job.id}" aria-label="대기열 아래로" ${i === jobs.length - 1 ? 'disabled' : ''}>↓</button>
        <button data-queue-cancel="${job.id}">취소 · 투입 IC 50% 환불</button></div>
    </article>`;
      })
      .join('') || '<p class="queue-empty">대기 중인 건설이 없습니다.</p>';
}
