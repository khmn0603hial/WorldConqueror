import { updateMarkup } from './update-markup';
import { convoyUsage } from '../engine/resource-routes';
import { cashFlow } from './office-dossiers';
import type { UiContext } from './context';
import { flag } from './nation';
import { buildingIcon } from './building-visuals';
import { escape, icon } from './icons';
import { nationState } from '../engine/construction/state';
import { assignedFactories } from '../engine/construction/factory-economy';
import { urbanPopulation } from '../engine/city-population';
import { manpowerBalance } from '../engine/manpower';
import { warSupport } from '../engine/bot-technology';
import { historicalCountryName } from '../engine/german-focus-bonuses';
export function refreshNationalStatus(ctx: UiContext) {
  const nationId = ctx.ui.game.playerCountryId ?? ctx.ui.candidate;
  const country = ctx.index.countries.get(nationId)!;
  const state = ctx.construction.state;
  const name = ctx.ui.game.playerCountryId
    ? historicalCountryName(state, nationId, country.name)
    : country.name;
  const nation = nationState(ctx.construction.state, nationId);
  const badge = document.querySelector<HTMLElement>('#nation-medallion')!;
  if (badge.dataset.nation !== nationId || badge.dataset.nationName !== name) {
    badge.dataset.nation = nationId;
    badge.dataset.nationName = name;
    badge.innerHTML = flag(country, false, ctx.ui.game.playerCountryId ? state : undefined);
    badge.title = name;
    badge.setAttribute('aria-label', name + ' 국기 · 국가 탭 열기');
  }
  const ownedJobs = new Set(
    ctx.construction.state.queue.filter((j) => j.nationId === nationId).map((j) => j.id),
  );
  const used = [...assignedFactories(ctx.construction.state, ctx.construction.context)].reduce(
    (sum, [id, count]) => sum + (ownedJobs.has(id) ? count : 0),
    0,
  );
  const population = urbanPopulation(ctx.world.cities, nationId);
  const manpower = manpowerBalance(ctx.construction.state, ctx.construction.context, nationId);
  const people = (n: number) => n.toLocaleString('ko-KR');
  const convoy = ctx.construction.state.resources
    ? convoyUsage(ctx.construction.resourceGame, nationId)
    : { free: 0, total: 0, used: 0 };
  const metrics = [
    [
      'war-support',
      icon('flag'),
      `${warSupport(state, nationId)}%`,
      '전쟁 지지도',
      '교전 상태와 경제 동원법의 영향을 받습니다.',
    ],
    [
      'world-tension',
      icon('globe'),
      `${state.worldTension ?? 0}%`,
      '세계 긴장도',
      '선전포고와 독일 확장 중점에 따라 상승합니다.',
    ],
    [
      'political-power',
      icon('target'),
      (ctx.construction.state.politics?.[nationId]?.power ?? 20).toFixed(1),
      '정치력',
      '하루 +0.1 · 최대 1,000',
    ],

    [
      'convoys',
      icon('anchor'),
      `${convoy.free}/${convoy.total}`,
      '수송선',
      `가용 ${convoy.free} · 무역 배정 ${convoy.used}`,
    ],
    [
      'currency',
      icon('currency'),
      Math.floor(ctx.construction.state.resources?.nations[nationId]?.treasury ?? 0).toLocaleString(
        'ko-KR',
      ),
      '화폐',
      ctx.construction.state.resources ? cashFlow(ctx, nationId).join('\n') : '국고',
    ],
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
        ? `${(population.population / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만`
        : '—',
      '총인구',
      `민간인 ${people(manpower.civilian)}명 · 복무 중 ${people(manpower.inService)}명`,
    ],
    [
      'manpower',
      icon('flag'),
      people(manpower.available),
      '징집 인력',
      '훈련·편제 변경·사단 충원에 쓸 수 있는 인력',
    ],
    [
      'unemployment',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21 21 3M7 7h.01M17 17h.01"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/></svg>',
      `${nation.unemployment.toFixed(1)}%`,
      '실업률',
      '건설·철거에 따라 변동',
    ],
    ['states', icon('layers'), country.ownedStateIds.length, '주', '보유 주'],
  ];
  const root = document.querySelector<HTMLElement>('#national-status')!;
  const key = JSON.stringify([nationId, metrics]);
  if (root.dataset.key === key) return;
  root.dataset.key = key;
  updateMarkup(
    root,
    metrics
      .map(
        ([id, svg, value, label, title]) =>
          `<div class="national-metric" data-metric="${id}" aria-label="${label} ${value}"><span class="national-metric-icon" tabindex="0" role="img" aria-label="${label}" data-hint="${label} · ${escape(String(title))}">${svg}</span><b>${value}</b></div>`,
      )
      .join(''),
  );
}
