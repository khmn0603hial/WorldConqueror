import type { AtlasApp } from '../app';
import { BUILDING_CATALOG } from '../data/buildings';
import { provinceState } from '../engine/construction/state';
import { canConstruct, getMaxAllowedSlots } from '../engine/construction/rules';
import { $ } from './dom';
import { escape } from './icons';
export function bindTooltip(app: AtlasApp) {
  const { ctx, map } = app;
  const tooltip = $('#tooltip'),
    workspace = $('.workspace');
  let lastKey = '',
    width = workspace.clientWidth,
    height = workspace.clientHeight;
  new ResizeObserver(() => {
    width = workspace.clientWidth;
    height = workspace.clientHeight;
  }).observe(workspace);
  map.onHover = (state, province, x, y) => {
    if (!state) {
      tooltip.hidden = true;
      return;
    }
    tooltip.hidden = false;
    const store = ctx.construction,
      type = store.placement;
    const key = `${state.id}|${province?.id}|${ctx.ui.lens}|${store.nationId}|${type}|${store.state.nextId}|${store.state.tick}`;
    if (key !== lastKey) {
      lastKey = key;
      tooltip.innerHTML = `<b>${escape(province?.name ?? state.name)}</b>
        <span>${ctx.index.countries.get(state.ownerId)!.name}${store.nationId ? (state.ownerId === store.nationId ? ' · 플레이어' : ' · 적국') : ''}</span>`;
      if (type && province && store.nationId) {
        const profile = store.context.profiles.get(province.id)!;
        const construction = provinceState(store.state, store.context, province.id);
        const result = canConstruct(store.state, store.context, store.nationId, province.id, type);
        tooltip.innerHTML += `<small>${BUILDING_CATALOG[type].name} · ${BUILDING_CATALOG[type].costIC} IC<br>
          슬롯 ${construction.factorySlots.length} / ${getMaxAllowedSlots(construction, profile.urbanTier)} · 기반시설 Lv.${construction.infrastructure}<br>
          ${escape(result.ok ? BUILDING_CATALOG[type].effect : result.reason!)}</small>`;
      } else {
        tooltip.innerHTML += `<small>${
          ctx.ui.lens === 'provinces' && province
            ? `프로빈스 ${state.provinceIds.indexOf(province.id) + 1} / ${state.provinceIds.length}`
            : `${state.provinceIds.length} 프로빈스 · ${state.cityIds.length} 도시`
        }</small>`;
      }
    }
    tooltip.style.transform = `translate(${Math.max(0, Math.min(x + 18, width - 245))}px, ${Math.max(0, Math.min(y + 18, height - 150))}px)`;
  };
}
