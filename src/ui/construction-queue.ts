import { economySpeed } from '../engine/economy';
import { tradeCivilianIC } from '../engine/resources';
import { TRADE_LAWS } from '../data/resources';
import { provinceState } from '../engine/construction/state';
import {
  assignedFactories,
  jobSpeed,
  infrastructureSpeedBonus,
} from '../engine/construction/factory-economy';
import type { UiContext } from './context';
import { BUILDING_CATALOG, CONSTRUCTION_BALANCE as B } from '../data/buildings';
import { buildingIcon, BUILDING_VISUALS } from './building-visuals';
import { estimatedTicks } from '../engine/construction/tick';
import { canProgressJob } from '../engine/construction/demolition-queue';
import { escape, icon } from './icons';

export function constructionQueue(ctx: UiContext) {
  const store = ctx.construction,
    nation = store.nationId!;
  const assigned = assignedFactories(store.state, store.context, store.allocation / 100);
  const jobs = store.state.queue.filter((job) => job.nationId === nation);
  const trade = tradeCivilianIC(store.state.resources, nation);
  return (
    `<div class="trade-factory-allocation" aria-label="무역에 사용 중인 민간공장">${icon('globe')}<span>무역에 사용 중인 민간공장</span><output class="assigned-factory-count">${trade}</output><button data-tab="resources" aria-label="무역 계약 보기">↗</button></div>` +
    (jobs
      .map((job, i) => {
        const rail = job.operation === 'rail';
        const building = rail ? { name: '철도' } : BUILDING_CATALOG[job.buildingType];
        const percent = Math.floor((job.investedIC / job.totalCostIC) * 100);
        const demolition = job.operation === 'demolish';
        const allowed = canProgressJob(store.state, store.context, job);
        const ticks = estimatedTicks(store.state, store.context, job.id, store.allocation / 100);
        const eta = ticks === null ? '공장 배정/조건 충족 대기' : `${((ticks * 6) / 24).toFixed(1)}일`;
        const factories = assigned.get(job.id) ?? 0;
        const speed = jobSpeed(store.state, store.context, job.id, factories);
        const infrastructure = provinceState(store.state, store.context, job.provinceId).infrastructure;
        const bonus = infrastructureSpeedBonus(infrastructure, job.buildingType);
        const law = store.state.resources?.nations[nation]?.law;
        const tradeBonus = law ? TRADE_LAWS[law].construction : 0;
        const economic = economySpeed(store.state, nation, job.buildingType);
        const totalMultiplier = (1 + bonus / 100) * (1 + tradeBonus) * economic;
        const hint = `건설 속도\n민간공장 ${factories}/15 · 투입률 ${((factories / 15) * 100).toFixed(0)}%\n기반시설 Lv.${infrastructure} · +${bonus}%${job.buildingType === 'INFRASTRUCTURE' ? ' (기반시설 공사에는 미적용)' : ''}\n무역 법안 · +${tradeBonus * 100}%\n경제 정책 · ${((economic - 1) * 100).toFixed(1)}%\n속도 보너스 합계 ${((totalMultiplier - 1) * 100).toFixed(1)}%\n기초 ${(factories * B.factoryICPerTick).toFixed(2)} × ${totalMultiplier.toFixed(3)} = ${speed.toFixed(2)} IC/6시간`;
        return `<article class="construction-job queue-strip ${demolition ? 'job-demolition' : ''}" data-operation="${job.operation ?? 'build'}" data-job="${job.id}">
      <span class="queue-building" style="color:${BUILDING_VISUALS[job.buildingType].color}" title="${building.name}">${rail ? '▰' : buildingIcon(job.buildingType)}</span>
      <div class="queue-body"><button class="queue-location" data-province-focus="${job.provinceId}">${escape(ctx.index.provinces.get(job.provinceId)!.name)}</button>
        <span class="queue-name">${demolition ? '✕ 철거 · ' : ''}${building.name}</span>
        <div class="striped-progress" role="progressbar" aria-label="${building.name} ${demolition ? '철거 ' : ''}진행률" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${percent}%"></i><b>${percent}%</b></div>
        <div class="queue-assignment" title="민간공장 자동 배정 · 최대 15개 · ${jobSpeed(store.state, store.context, job.id, assigned.get(job.id) ?? 0).toFixed(1)} IC/6시간"><span aria-hidden="true">⚙</span><output class="assigned-factory-count" aria-label="자동 배정 민간공장">${assigned.get(job.id) ?? 0}</output><small>${eta}</small><span class="construction-speed" data-hint-icon="speed" tabindex="0" data-hint="${escape(hint)}" aria-label="건설 속도">${icon('speed')} ${speed.toFixed(1)} IC/6h</span></div>
        ${!allowed.ok ? `<p class="construction-warning">${escape(allowed.reason!)}</p>` : ''}
      </div><div class="queue-actions"><button data-queue-down="${job.id}" aria-label="대기열 아래로" title="클릭해서 내릴 수 있음" ${i === jobs.length - 1 ? 'disabled' : ''}>↓</button><button data-queue-up="${job.id}" aria-label="대기열 위로" ${i === 0 ? 'disabled' : ''}>↑</button><button data-queue-cancel="${job.id}" aria-label="${demolition ? '철거' : '건설'} 취소 · 투입 IC 50% 환불" title="취소 · 투입 IC 50% 환불">×</button></div>
    </article>`;
      })
      .join('') || '<p class="queue-empty">대기 중인 건설이 없습니다.</p>')
  );
}
