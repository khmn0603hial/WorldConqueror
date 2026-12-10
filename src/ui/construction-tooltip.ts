import { getScienceModifiers } from '../engine/science-tech';
import { TRADE_LAWS } from '../data/resources';
import { infrastructureSpeedBonus } from '../engine/construction/factory-economy';
import type { UiContext } from './context';
import { BUILDING_CATALOG, SLOT_BUILDINGS } from '../data/buildings';
import { BUILDING_VISUALS, buildingIcon } from './building-visuals';
import { provinceState } from '../engine/construction/state';
import { getMaxAllowedSlots, hardCap } from '../engine/construction/rules';
const point = (angle: number, r = 100) => [110 + Math.cos(angle) * r, 110 + Math.sin(angle) * r];
export function constructionTooltip(ctx: UiContext, id: string, interactive = false) {
  const store = ctx.construction,
    profile = store.context.profiles.get(id)!;
  const province = provinceState(store.state, store.context, id);
  const owner = store.state.army?.annexed?.[id] ?? profile.ownerId;
  const law = store.state.resources?.nations[owner]?.law;
  const tradeBonus = law ? TRADE_LAWS[law].construction : 0;
  const infraBonus = infrastructureSpeedBonus(province.infrastructure, 'CIVILIAN_COMPLEX');
  const totalBonus = ((1 + infraBonus / 100) * (1 + tradeBonus) - 1) * 100;
  const hubCount = province.factorySlots.filter((f) => f.type === 'SUPPLY_DEPOT').length;
  const hubPending = store.state.queue.filter(
    (j) => j.provinceId === id && j.buildingType === 'SUPPLY_DEPOT' && j.operation !== 'demolish',
  ).length;
  const bonus = getScienceModifiers(store.state, owner).maxSlotsBonus;
  const cap = Math.max(0, hardCap(profile.urbanTier, bonus) - hubCount - hubPending),
    allowed = Math.max(
      0,
      getMaxAllowedSlots(province, profile.urbanTier, bonus) - hubCount - hubPending,
    );
  const factories = province.factorySlots.filter((f) => f.type !== 'SUPPLY_DEPOT');
  const jobs = store.state.queue.filter((j) => j.provinceId === id && j.operation !== 'demolish');
  const reserved = jobs.filter(
    (j) => BUILDING_CATALOG[j.buildingType].isSlotBuilding && j.buildingType !== 'SUPPLY_DEPOT',
  );
  const count = (type: string) => province.factorySlots.filter((f) => f.type === type).length;
  const groups = SLOT_BUILDINGS.filter((b) => b.id !== 'SUPPLY_DEPOT').map((b) => ({
    id: b.id,
    label: BUILDING_VISUALS[b.id].short,
    count: count(b.id),
    color: BUILDING_VISUALS[b.id].color,
  }));
  const sections = [
    ...groups,
    { id: 'reserved', label: '예약', count: reserved.length, color: '#e78b2e' },
    {
      id: 'free',
      label: '빈 슬롯',
      count: Math.max(0, allowed - factories.length - reserved.length),
      color: '#d8cfb5',
    },
    { id: 'locked', label: '잠김', count: cap - allowed, color: '#9b927f' },
  ];
  let angle = -Math.PI / 2;
  const paths = sections
    .filter((s) => s.count > 0)
    .map((section) => {
      const size = (section.count / Math.max(1, cap)) * Math.PI * 2,
        end = angle + size;
      const [x, y] = point(angle),
        [x2, y2] = point(end);
      const d =
        size >= Math.PI * 2 - 0.0001
          ? ''
          : `M110 110 L${x} ${y} A100 100 0 ${size > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`;
      const [lx, ly] = point(angle + size / 2, 65);
      angle = end;
      const shape = d
        ? `<path d="${d}" style="fill:${section.color}"/>`
        : `<circle cx="110" cy="110" r="100" style="fill:${section.color}"/>`;
      const percent = (section.count / Math.max(1, cap)) * 100;
      return `<g data-pie-category="${section.id}" data-percent="${percent}"><title>${section.label} ${percent.toFixed(0)}%</title>${shape}${percent > 12 ? `<text x="${lx}" y="${ly}" text-anchor="middle">${section.label}<tspan x="${lx}" dy="14">${section.count}</tspan></text>` : ''}</g>`;
    })
    .join('');
  const demolishing = (target: string) =>
    store.state.queue.some(
      (j) => j.operation === 'demolish' && j.provinceId === id && j.targetId === target,
    );
  const slots = Array.from({ length: cap }, (_, i) => {
    const factory = factories[i],
      reservation = reserved[i - factories.length];
    const locked = i >= allowed;
    const name = factory
      ? BUILDING_CATALOG[factory.type].name
      : reservation
        ? '예약: ' + BUILDING_CATALOG[reservation.buildingType].name
        : locked
          ? '잠김'
          : '빈 슬롯';
    const a = -Math.PI / 2 + ((i + 0.5) / Math.max(1, cap)) * Math.PI * 2;
    return `<span class="factory-slot ${factory ? 'occupied' : reservation ? 'reserved' : locked ? 'locked' : ''}" style="left:${110 + Math.cos(a) * 105}px;top:${110 + Math.sin(a) * 105}px;--slot-color:${factory ? BUILDING_VISUALS[factory.type].color : '#e78b2e'}" aria-label="${name}" title="${name}">${factory ? '▥' : reservation ? '◷' : locked ? '×' : '·'}${interactive && factory && profile.ownerId === store.nationId ? `<button class="demolish-x ${demolishing(factory.id) ? 'demolition-pending' : ''}" ${demolishing(factory.id) ? 'disabled' : ''} data-demolish="${factory.id}" data-target-province="${id}" aria-label="${name} 철거" title="${name} 철거">×</button>` : ''}</span>`;
  }).join('');
  return `<div class="industry-wheel slot-wheel"><svg viewBox="0 0 220 220" role="img" aria-label="슬롯 점유 비율">${paths}</svg><strong title="사용 / 해금 슬롯">${factories.length}/${allowed}</strong><div class="pie-slots" aria-label="건설 슬롯">${slots}</div></div>
 <div class="pie-small-legend" aria-label="작은 비율 및 0% 항목">${groups
   .filter((s) => s.count / Math.max(1, cap) <= 0.12)
   .map(
     (s) =>
       `<span class="${s.count ? '' : 'zero-share'}" title="${BUILDING_CATALOG[s.id].name}: ${((s.count / Math.max(1, cap)) * 100).toFixed(0)}%" aria-label="${BUILDING_CATALOG[s.id].name} ${s.count}">${buildingIcon(s.id)}${s.count ? `${s.count} · ` : ''}${((s.count / Math.max(1, cap)) * 100).toFixed(0)}%</span>`,
   )
   .join('')}</div>
 <div class="pie-meta"><span title="기반시설">▱ ${province.infrastructure}/5</span>${jobs.length ? `<span class="reserved-count" title="예약">◷ ${jobs.length}</span>` : ''}<span tabindex="0" data-hint-icon="speed" data-hint="건설 속도 보너스&#10;기반시설 Lv.${province.infrastructure} · +${infraBonus}%&#10;무역 법안 +${tradeBonus * 100}%&#10;속도 보너스 합계 +${totalBonus.toFixed(1)}%&#10;기반시설 공사에는 기반시설 보너스 미적용" aria-label="건설 속도 보너스">◷ +${totalBonus.toFixed(1)}%</span><span title="최대 슬롯">▦ ${cap}</span>${hubCount ? `<span title="보급중심지 · 별도 슬롯">▣ ${hubCount}</span>` : ''}</div>`;
}
