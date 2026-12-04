import type { UiContext } from './context';
import { $ } from './dom';
import { escape } from './icons';
import { provinceState } from '../engine/construction/state';
import { canConstruct, getMaxAllowedSlots, hardCap } from '../engine/construction/rules';
import { provinceEffects } from '../engine/construction/effects';
import { BUILDING_CATALOG, WORK_BUILDINGS } from '../data/buildings';

export function refreshProvinceConstruction(ctx: UiContext) {
  const root = $('#province-construction'),
    id = ctx.ui.provinceId;
  if (!root || !id || !ctx.construction.nationId) return;
  const store = ctx.construction,
    profile = store.context.profiles.get(id)!;
  const province = provinceState(store.state, store.context, id);
  const jobs = store.state.queue.filter((job) => job.provinceId === id);
  const effects = provinceEffects(store.state, store.context, id);
  const key = JSON.stringify([
    province,
    effects,
    jobs.map((j) => j.id),
    store.placement,
    store.nationId,
  ]);
  if (root.dataset.key === key) return;
  root.dataset.key = key;
  const allowed = getMaxAllowedSlots(province, profile.urbanTier),
    maximum = hardCap(profile.urbanTier);
  const own = profile.ownerId === store.nationId;
  const selected = store.placement ? BUILDING_CATALOG[store.placement] : null;
  const placement = selected
    ? canConstruct(store.state, store.context, store.nationId!, id, selected.id)
    : null;
  const reserved = jobs.filter((job) => BUILDING_CATALOG[job.buildingType].isSlotBuilding).length;
  root.innerHTML = `
    <section class="province-industry" aria-label="프로빈스 건설 정보">
      <div class="industry-heading"><b>${{ RURAL: '비도시', TOWN: '중소도시', METROPOLIS: '대도시' }[profile.urbanTier]}</b>
        <span>${profile.isCoastal ? '해안' : '내륙'}</span></div>
      <p class="infra-level">기반시설 <strong>Lv.${province.infrastructure} / 5</strong></p>
      <p class="slot-summary">산업 슬롯 ${province.factorySlots.length} / ${allowed} <small>예약 ${reserved} · 최대 ${maximum}</small></p>
      <div class="factory-slots">${Array.from({ length: maximum }, (_, i) => {
        const factory = province.factorySlots[i];
        const name = factory
          ? BUILDING_CATALOG[factory.type].name
          : i >= allowed
            ? '인프라로 해금'
            : '빈 슬롯';
        return `<span class="factory-slot ${factory ? 'occupied' : i >= allowed ? 'locked' : ''}" title="${name}" aria-label="${name}">${factory ? '▥' : i >= allowed ? '🔒' : '＋'}</span>`;
      }).join('')}</div>
      <ul class="installed-factories">${province.factorySlots.map((factory) => `<li>${BUILDING_CATALOG[factory.type].name}</li>`).join('')}</ul>
      <dl class="works-list">${WORK_BUILDINGS.filter((b) => b.id !== 'INFRASTRUCTURE')
        .map(
          (building) => `
        <div><dt>${building.name}</dt><dd>${province.works[building.id as keyof typeof province.works]} / ${building.maxLevel}</dd></div>
      `,
        )
        .join('')}</dl>
      <p class="effects-note">공장 효율 ×${effects.productionMultiplier.toFixed(1)} · 보급 +${effects.supplyBonus}<br>
        방어 +${Math.round(effects.defenseBonus * 100)}% · 항공기 ${effects.aircraftCapacity}기</p>
      <button class="secondary full" data-upgrade="${id}" ${!own || !canConstruct(store.state, store.context, store.nationId!, id, 'INFRASTRUCTURE').ok ? 'disabled' : ''}>기반시설 증설 예약</button>
      <button class="secondary full" data-open-construction>건설 서류철 열기</button>
      ${
        selected
          ? `<button class="primary full" data-place-here="${id}" ${placement?.ok ? '' : 'disabled'}>${selected.name} 예약</button>
        ${placement?.reason ? `<p class="construction-warning">${escape(placement.reason)}</p>` : ''}`
          : ''
      }
      <button class="damage-test" data-damage="${id}" ${!own || province.infrastructure <= 1 ? 'disabled' : ''}>테스트: 인프라 폭격 −1</button>
      ${province.unrestRisk ? `<p class="construction-warning">철거로 인한 지역 불안 위험 ${Math.round(province.unrestRisk * 100)}%</p>` : ''}
    </section>`;
}
