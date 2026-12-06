import { battleDetail } from './battle-detail';
import { provinceEffects } from '../engine/construction/effects';
import { cityPopulationDescription } from '../engine/city-population';
import type { UiContext } from './context';
import { constructionTooltip } from './construction-tooltip';
import { BUILDING_CATALOG, WORK_BUILDINGS } from '../data/buildings';
import { buildingIcon } from './building-visuals';
import { provinceState } from '../engine/construction/state';
import { canConstruct } from '../engine/construction/rules';
import { escape } from './icons';

export function provinceCard(ctx: UiContext, id: string) {
  const store = ctx.construction,
    profile = store.context.profiles.get(id)!;
  const province = provinceState(store.state, store.context, id);
  const demolishing = (target: string) =>
    store.state.queue.some(
      (j) => j.operation === 'demolish' && j.provinceId === id && j.targetId === target,
    );
  const cityId = ctx.index.provinces.get(id)?.cityId;
  const population =
    cityId && ctx.ui.tab === 'construction'
      ? `<p class="province-city-population">♙ ${cityPopulationDescription(cityId)}</p>`
      : '';
  const own = profile.ownerId === store.nationId;
  const radar = province.works.RADAR_TOWER
    ? provinceEffects(store.state, store.context, id).radarRange
    : 0;
  const selected = store.placement ? BUILDING_CATALOG[store.placement] : null;
  const allowed = selected
    ? canConstruct(store.state, store.context, store.nationId!, id, selected.id)
    : null;
  return `<section class="province-card" aria-label="프로빈스 건설 정보"><header><b>${escape(profile.name)}</b><span>${profile.isCoastal ? '⚓' : ''}</span></header>
    ${battleDetail(ctx, id, province.works.FORTIFICATIONS)}${population}${radar ? `<p>레이더 감시 · ${radar}칸</p>` : ''}${constructionTooltip(ctx, id, true)}
    <div class="works-chips">${WORK_BUILDINGS.map((building) => {
      const level =
        building.id === 'INFRASTRUCTURE'
          ? province.infrastructure
          : province.works[building.id as keyof typeof province.works];
      const queued = store.state.queue.filter(
        (j) => j.provinceId === id && j.buildingType === building.id && j.operation !== 'demolish',
      ).length;
      const can = canConstruct(store.state, store.context, store.nationId!, id, building.id);
      return `<span class="work-cell"><button data-quick-build="${building.id}" data-target-province="${id}" title="${building.name} ${level}/${building.maxLevel}" aria-label="${building.name} 증설" ${!own || !can.ok ? 'disabled' : ''}>${buildingIcon(building.id)}<span>${level}${queued ? `<em class="reserved-count">+${queued}</em>` : ''}</span></button>${own && level > (building.id === 'INFRASTRUCTURE' ? 1 : 0) ? `<button class="demolish-x ${demolishing(building.id) ? 'demolition-pending' : ''}" ${demolishing(building.id) ? 'disabled' : ''} data-demolish="${building.id}" data-target-province="${id}" title="${building.name} 철거" aria-label="${building.name} 철거">×</button>` : ''}</span>`;
    }).join('')}</div>
    ${selected ? `<button class="primary full selected-blueprint" data-place-here="${id}" aria-label="${selected.name} 예약" ${allowed?.ok ? '' : 'disabled'}>${buildingIcon(selected.id)} ＋</button>${allowed?.reason ? `<p class="construction-warning">${escape(allowed.reason)}</p>` : ''}` : ''}
    <div class="hub-inventory">${province.factorySlots
      .filter((f) => f.type === 'SUPPLY_DEPOT')
      .map(
        (f) =>
          `<span class="hub-cell">${buildingIcon('SUPPLY_DEPOT')}${own ? `<button class="demolish-x ${demolishing(f.id) ? 'demolition-pending' : ''}" ${demolishing(f.id) ? 'disabled' : ''} data-demolish="${f.id}" data-target-province="${id}" title="보급중심지 철거" aria-label="보급중심지 철거">×</button>` : ''}</span>`,
      )
      .join('')}</div>
    <div class="province-more"><button class="damage-test" data-damage="${id}" ${!own || province.infrastructure <= 1 ? 'disabled' : ''}>테스트: 기반시설 −1</button><button class="secondary full" data-open-construction>건설</button></div>
  </section>`;
}
