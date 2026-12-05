import { assignedFactories, jobSpeed } from '../engine/construction/factory-economy';
import type { UiContext } from './context';
import { BUILDING_CATALOG } from '../data/buildings';
import { buildingIcon, BUILDING_VISUALS } from './building-visuals';
import { estimatedTicks } from '../engine/construction/tick';
import { canProgressJob } from '../engine/construction/demolition-queue';
import { escape } from './icons';

export function constructionQueue(ctx: UiContext) {
  const store = ctx.construction,
    nation = store.nationId!;
  const assigned = assignedFactories(store.state, store.context, store.allocation / 100);
  const jobs = store.state.queue.filter((job) => job.nationId === nation);
  return (
    jobs
      .map((job, i) => {
        const building = BUILDING_CATALOG[job.buildingType];
        const percent = Math.floor((job.investedIC / job.totalCostIC) * 100);
        const demolition = job.operation === 'demolish';
        const allowed = canProgressJob(store.state, store.context, job);
        const ticks = estimatedTicks(store.state, store.context, job.id, store.allocation / 100);
        const eta =
          ticks === null ? '공장 배정/조건 충족 대기' : `약 ${((ticks * 6) / 24).toFixed(1)}일`;
        return `<article class="construction-job queue-strip ${demolition ? 'job-demolition' : ''}" data-operation="${job.operation ?? 'build'}" data-job="${job.id}">
      <span class="queue-building" style="color:${BUILDING_VISUALS[job.buildingType].color}" title="${building.name}">${buildingIcon(job.buildingType)}</span>
      <div class="queue-body"><button class="queue-location" data-province-focus="${job.provinceId}">${escape(ctx.index.provinces.get(job.provinceId)!.name)}</button>
        <span class="queue-name">${demolition ? '✕ 철거 · ' : ''}${building.name}</span>
        <div class="striped-progress" role="progressbar" aria-label="${building.name} ${demolition ? '철거 ' : ''}진행률" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${percent}%"></i><b>${percent}%</b></div>
        <label class="factory-assignment" title="이 작업에 투입할 민간공장 상한">⚙ <input type="number" min="0" max="15" data-factory-limit="${job.id}" aria-label="작업 민간공장 상한" value="${job.factoryLimit ?? 15}"></label><small>⚙ ${assigned.get(job.id) ?? 0}/15 · ${jobSpeed(store.state, store.context, job.id, assigned.get(job.id) ?? 0).toFixed(1)} IC/6h</small><small>${eta} · 남은 ${(job.totalCostIC - job.investedIC).toFixed(0)} IC</small>
        ${!allowed.ok ? `<p class="construction-warning">${escape(allowed.reason!)}</p>` : ''}
      </div><div class="queue-actions"><button data-queue-down="${job.id}" aria-label="대기열 아래로" title="클릭해서 내릴 수 있음" ${i === jobs.length - 1 ? 'disabled' : ''}>↓</button><button data-queue-up="${job.id}" aria-label="대기열 위로" ${i === 0 ? 'disabled' : ''}>↑</button><button data-queue-cancel="${job.id}" aria-label="${demolition ? '철거' : '건설'} 취소 · 투입 IC 50% 환불" title="취소 · 투입 IC 50% 환불">×</button></div>
    </article>`;
      })
      .join('') || '<p class="queue-empty">대기 중인 건설이 없습니다.</p>'
  );
}
