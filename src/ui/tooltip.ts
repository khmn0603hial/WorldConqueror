import { regionAuthority } from '../engine/region-authority';
import { stateIndustry } from '../engine/economy';
import { partyNames, partyColors } from '../engine/politics';
import { regionalProfile } from '../engine/regional-politics';
import { activePort } from '../engine/resource-routes';
import { effectiveTradeDeals } from '../engine/resources';
import { provinceProduction, resourceOutputMultiplier } from '../engine/resources';
import { RESOURCE_VISUALS } from '../data/resources';
import { icon } from './icons';
import { constructionTooltip } from './construction-tooltip';
import type { AtlasApp } from '../app';
import { BUILDING_CATALOG } from '../data/buildings';
import { provinceState } from '../engine/construction/state';
import { canConstruct, getMaxAllowedSlots } from '../engine/construction/rules';
import { $ } from './dom';
import { escape } from './icons';
import { isSupplyHub, supplyAccess, territory } from '../engine/railway';
import { supplyField } from '../engine/supply';
export function bindTooltip(app: AtlasApp) {
  const { ctx, map } = app;
  const tooltip = $('#tooltip'),
    workspace = $('.workspace');
  const controls = $('.map-controls');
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
    lastKey = '';
    if (current && !tooltip.hidden) map.onHover(...current);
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
    const politics = ctx.ui.civicMap && ctx.ui.tab === 'politics';
    const economy = ctx.ui.civicMap && ctx.ui.tab === 'economy';
    const key = `${state.id}|${province?.id}|${ctx.ui.lens}|${store.nationId}|${type}|${store.state.nextId}|${store.state.tick}|${ctx.ui.constructionMap}|${ctx.ui.resourceMap ? ctx.ui.resourceType : ''}|${ctx.ui.supplyMap}|${politics}|${economy}|${store.state.resources?.nations[store.nationId ?? '']?.law}`;
    if (key !== lastKey) {
      lastKey = key;
      let supply = '';
      if (ctx.ui.supplyMap && province && store.nationId) {
        const profile = store.context.profiles.get(province.id);
        if (supplyAccess(store.state, store.context, store.nationId, province.id)) {
          const percent = supplyField(store.state, store.context).get(province.id) ?? 0;
          supply = `<small><b>보급량 ${Math.round(percent)}%</b></small>`;
        } else if (profile && isSupplyHub(store.state, profile)) {
          const holder = territory(store.state, store.context, province.id) ?? '';
          const hostile = store.state.resources?.nations[store.nationId]?.atWarWith.includes(holder);
          supply = `<small><b>${hostile ? '적 보급허브' : '외국 보급허브'}</b></small>`;
        }
      }
      const { controllers } = regionAuthority(state, store.state.army, province?.id);
      const holders = controllers.map(([id]) => ctx.index.countries.get(id)?.name ?? id).join(' · ');
      tooltip.innerHTML = `<b>${escape(politics || economy ? state.name : (province?.name ?? state.name))}</b>${supply}
        <span>${escape(holders)}${controllers.length === 1 && controllers[0][0] === store.nationId ? ' · 플레이어' : ''}</span>`;
      if (ctx.ui.constructionMap && province && store.nationId)
        tooltip.innerHTML += constructionTooltip(ctx, province.id);
      if (politics) {
        const { popularity, risk } = regionalProfile(store.state, state);
        tooltip.innerHTML +=
          '<small>주 정당 지지율</small>' +
          partyNames(state.ownerId)
            .map(
              (party, i) =>
                `<small><b style="color:${partyColors(state.ownerId)[i]}">●</b> ${party} ${popularity[i].toFixed(1)}%</small>`,
            )
            .join('') +
          `<small>주 소요 위험 ${risk.toFixed(0)}%</small>`;
      }
      if (economy) {
        const { risk } = regionalProfile(store.state, state);
        tooltip.innerHTML += `<small>주 산업 시설 ${stateIndustry(store.state, state.provinceIds)}개</small><small>주 소요 위험 ${risk.toFixed(0)}%</small>`;
      }
      if (!economy && !politics && (!ctx.ui.constructionMap || !province)) {
        tooltip.innerHTML += `<small>${state.provinceIds.length} 프로빈스</small>`;
      }
      if (province && !politics && !economy) {
        const port = store.state.provinces[province.id]?.works.NAVAL_PORT ?? 0;
        if (port && store.state.resources) {
          const game = store.resourceGame;
          const owner = game.provinces[province.id]?.controllerId;
          tooltip.innerHTML += `<small>⚓ ${escape(store.context.profiles.get(province.id)?.portName ?? '항구')} Lv.${port}</small>`;
          if (owner && activePort(game, owner)?.id === province.id) {
            for (const deal of effectiveTradeDeals(game)) {
              if (deal.routeType !== 'SEA' || (deal.importerId !== owner && deal.exporterId !== owner))
                continue;
              tooltip.innerHTML += `<small>${deal.importerId === owner ? '입항' : '출항'} · ${RESOURCE_VISUALS[deal.resourceType].name} ${(deal.units * deal.efficiency).toFixed(1)}/일</small>`;
            }
          } else tooltip.innerHTML += '<small>정기 무역 물동량 0/일</small>';
        }
        const resource = store.context.resourceGeography?.provinces[province.id];
        if (ctx.ui.resourceMap && resource) {
          const resourceType = ctx.ui.resourceType;
          const game = store.resourceGame;
          const daily =
            provinceProduction(resource, game, resourceType) *
            resourceOutputMultiplier(game, resource.controllerId);
          tooltip.innerHTML += `<small class="map-resource-detail">${icon(resourceType.toLowerCase())} ${RESOURCE_VISUALS[resourceType].name} ${daily.toFixed(1)}/일</small>`;
        }
      }
      tipHeight = tooltip.offsetHeight;
    }
    const tipWidth = tooltip.offsetWidth || 245;
    let left = Math.max(0, Math.min(x + 18, width - tipWidth - 8));
    let top = Math.max(0, Math.min(y + 18, height - tipHeight - 8));
    if (
      left + tipWidth > controls.offsetLeft &&
      top + tipHeight > controls.offsetTop &&
      left < controls.offsetLeft + controls.offsetWidth &&
      top < controls.offsetTop + controls.offsetHeight
    ) {
      const above = controls.offsetTop - tipHeight - 8;
      if (above >= 0) top = above;
      else left = Math.max(0, controls.offsetLeft - tipWidth - 8);
    }
    tooltip.style.transform = `translate(${left}px, ${top}px)`;
  };
}
