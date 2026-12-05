import type { UiContext } from './context';
import { flag } from './nation';
import { buildingIcon } from './building-visuals';
import { icon } from './icons';
import { nationState } from '../engine/construction/state';
import { assignedFactories } from '../engine/construction/factory-economy';
import { urbanPopulation } from '../engine/city-population';
export function refreshNationalStatus(ctx: UiContext) {
  const nationId = ctx.ui.game.playerCountryId ?? ctx.ui.candidate;
  const country = ctx.index.countries.get(nationId)!;
  const nation = nationState(ctx.construction.state, nationId);
  const badge = document.querySelector<HTMLElement>('#nation-medallion')!;
  if (badge.dataset.nation !== nationId) {
    badge.dataset.nation = nationId;
    badge.innerHTML = flag(country);
    badge.title = country.name;
    badge.setAttribute('aria-label', country.name + ' 국기 · 국가로 이동');
  }
  const ownedJobs = new Set(
    ctx.construction.state.queue.filter((j) => j.nationId === nationId).map((j) => j.id),
  );
  const used = [...assignedFactories(ctx.construction.state, ctx.construction.context)].reduce(
    (sum, [id, count]) => sum + (ownedJobs.has(id) ? count : 0),
    0,
  );
  const population = urbanPopulation(ctx.world.cities, nationId);
  const metrics = [
    [
      'civilian',
      buildingIcon('CIVILIAN_COMPLEX'),
      nation.buildingCounts.CIVILIAN_COMPLEX,
      '민간공장',
      `건설 배정 ${used} / 보유 ${nation.buildingCounts.CIVILIAN_COMPLEX}`,
    ],
    [
      'military',
      buildingIcon('MILITARY_ARSENAL'),
      nation.buildingCounts.MILITARY_ARSENAL,
      '군수공장',
      '군수 생산 라인',
    ],
    [
      'population',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3"/><path d="M5 22v-6a7 7 0 0 1 14 0v6M8 22v-7m8 7v-7"/></svg>',
      population.known
        ? `${population.approximate ? '약 ' : ''}${(population.population / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만`
        : '—',
      '도시 인구',
      `게임에 구현된 도시 인구 합계 · ${population.known}/${population.total}개 도시 · 대략치 ${population.approximate}개 포함 · ${population.known ? population.earliest + '–' + population.latest + '년 자료' : '당시 자료 미확인'} · 전국 인구가 아님`,
    ],
    [
      'unemployment',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21 21 3M7 7h.01M17 17h.01"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/></svg>',
      `${nation.unemployment.toFixed(1)}%`,
      '실업률',
      '건설·철거에 따라 변하는 게임 실업률',
    ],
    ['steel', buildingIcon('HEAVY_SMELTER'), Math.floor(nation.steel), '철강', '철강 비축량'],
    ['states', icon('layers'), country.ownedStateIds.length, '주', '보유 주'],
  ];
  const root = document.querySelector<HTMLElement>('#national-status')!;
  const key = JSON.stringify([nationId, metrics]);
  if (root.dataset.key === key) return;
  root.dataset.key = key;
  root.innerHTML = metrics
    .map(
      ([id, svg, value, label, title]) =>
        `<div class="national-metric" data-metric="${id}" aria-label="${label} ${value}"><span class="national-metric-icon" tabindex="0" role="img" aria-label="${label}" data-hint="${label} · ${title}">${svg}</span><b>${value}</b></div>`,
    )
    .join('');
}
