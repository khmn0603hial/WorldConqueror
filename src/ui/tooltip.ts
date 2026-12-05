import { RESOURCE_TYPES, RESOURCE_VISUALS } from '../data/resources';
import { icon } from './icons';
import { constructionTooltip } from './construction-tooltip';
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
    height = workspace.clientHeight,
    tipHeight = 150;
  new ResizeObserver(() => {
    width = workspace.clientWidth;
    height = workspace.clientHeight;
    lastKey = '';
    tipHeight = tooltip.offsetHeight;
  }).observe(workspace);
  let current: Parameters<typeof map.onHover> | null = null;
  ctx.construction.subscribe(() => {
    if (current && !tooltip.hidden && (ctx.ui.constructionMap || ctx.ui.resourceMap))
      map.onHover(...current);
  });
  map.onHover = (state, province, x, y) => {
    current = [state, province, x, y];
    app.constructionOverlay.hover(ctx.ui.constructionMap ? (province?.id ?? null) : null);
    tooltip.classList.toggle('construction-tooltip', ctx.ui.constructionMap && !!province);
    if (!state) {
      tooltip.hidden = true;
      return;
    }
    tooltip.hidden = false;
    const store = ctx.construction,
      type = store.placement;
    const key = `${state.id}|${province?.id}|${ctx.ui.lens}|${store.nationId}|${type}|${store.state.nextId}|${store.state.tick}|${ctx.ui.constructionMap}|${ctx.ui.resourceMap}|${store.state.resources?.nations[store.nationId ?? '']?.law}`;
    if (key !== lastKey) {
      lastKey = key;
      tooltip.innerHTML = `<b>${escape(province?.name ?? state.name)}</b>
        <span>${ctx.index.countries.get(state.ownerId)!.name}${store.nationId ? (state.ownerId === store.nationId ? ' · 플레이어' : ' · 적국') : ''}</span>`;
      if (ctx.ui.constructionMap && province && store.nationId)
        tooltip.innerHTML += constructionTooltip(ctx, province.id);
      if (!ctx.ui.constructionMap || !province) {
        tooltip.innerHTML += `<small>${state.provinceIds.length} 프로빈스</small>`;
      }
      if (province) {
        const port = store.state.provinces[province.id]?.works.NAVAL_PORT ?? 0;
        if (port) tooltip.innerHTML += `<small>⚓ 항구 Lv.${port}</small>`;
        const resource = store.context.resourceGeography?.provinces[province.id];
        if (ctx.ui.resourceMap && resource) {
          const factories = store.state.provinces[province.id]?.factorySlots ?? [];
          tooltip.innerHTML += RESOURCE_TYPES.map((r) => {
            const bonus =
              r === 'STEEL' || r === 'RARE_METALS'
                ? resource.base[r] * factories.filter((f) => f.type === 'HEAVY_SMELTER').length * 0.5
                : r === 'OIL'
                  ? factories.filter((f) => f.type === 'SYNTHETIC_PLANT').length * 8
                  : 0;
            return `<small>${icon(r.toLowerCase())} ${RESOURCE_VISUALS[r].name} ${(resource.base[r] + bonus).toFixed(1)}/일</small>`;
          }).join('');
        }
      }
      tipHeight = tooltip.offsetHeight;
    }
    tooltip.style.transform = `translate(${Math.max(0, Math.min(x + 18, width - 245))}px, ${Math.max(0, Math.min(y + 18, height - tipHeight - 8))}px)`;
  };
}
