import type { UiContext } from './context';
import { BUILDING_CATALOG, SLOT_BUILDINGS } from '../data/buildings';
import { BUILDING_VISUALS } from './building-visuals';
import { provinceState } from '../engine/construction/state';
import { getMaxAllowedSlots, hardCap } from '../engine/construction/rules';

export function constructionTooltip(ctx: UiContext, id: string) {
  const store = ctx.construction,
    profile = store.context.profiles.get(id)!;
  const province = provinceState(store.state, store.context, id);
  const cap = hardCap(profile.urbanTier),
    allowed = getMaxAllowedSlots(province, profile.urbanTier);
  const count = (type: string) => province.factorySlots.filter((f) => f.type === type).length;
  let start = 0;
  const segments = SLOT_BUILDINGS.filter((b) => count(b.id)).map((building) => {
    const end = start + (count(building.id) / cap) * 100;
    const segment = `${BUILDING_VISUALS[building.id].color} ${start}% ${end}%`;
    start = end;
    return segment;
  });
  segments.push(`#26382d ${start}% 100%`);
  const jobs = store.state.queue.filter((j) => j.provinceId === id).length;
  return `<div class="industry-wheel" style="--factory-pie:conic-gradient(${segments.join(',')})">
    <svg viewBox="0 0 200 200" aria-hidden="true"><path d="M100 0V200M13 50l174 100M13 150 187 50"/></svg>
    ${SLOT_BUILDINGS.map((building, i) => `<span class="wheel-sector sector-${i}" style="--building-color:${BUILDING_VISUALS[building.id].color}">${BUILDING_VISUALS[building.id].short}<b>${count(building.id)}/${Math.min(cap, BUILDING_CATALOG[building.id].maxLevel)}</b></span>`).join('')}
    <strong>${province.factorySlots.length}/${cap}</strong>
  </div><small>기반시설 효율 ${province.infrastructure}/5 · 건설 속도 +${province.infrastructure * 15}%<br>
  해금 슬롯 ${allowed}/${cap} · 빈 슬롯 ${Math.max(0, allowed - province.factorySlots.length)}<br>
  ${jobs ? `● 건설 중 ${jobs}건` : '공사 없음'} · 회색 영역은 미사용 슬롯</small>`;
}
