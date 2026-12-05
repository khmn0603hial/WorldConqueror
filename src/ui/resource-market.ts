import type { UiContext } from './context';
import { RESOURCE_TYPES, RESOURCE_VISUALS, TRADE_LAWS } from '../data/resources';
import { allDomesticResources, effectiveTradeDeals } from '../engine/resources';
import { tradeRoute } from '../engine/resource-routes';
import { escape } from './icons';
export function resourceMarket(ctx: UiContext) {
  const game = ctx.construction.resourceGame,
    nation = ctx.construction.nationId!;
  const production = allDomesticResources(game);
  const type = ctx.ui.resourceType,
    deals = effectiveTradeDeals(game);
  const rows = ctx.world.countries
    .filter((c) => c.id !== nation && game.resources.nations[c.id])
    .map((country) => {
      const domestic = production[country.id];
      if (!domestic) return '';
      const capacity =
        (domestic.base[type] + domestic.bonus[type]) *
        TRADE_LAWS[game.resources.nations[country.id].law].exportShare;
      const committed = game.resources.deals
        .filter((d) => d.exporterId === country.id && d.resourceType === type)
        .reduce((sum, d) => sum + d.units, 0);
      const deal = deals.find(
        (d) => d.importerId === nation && d.exporterId === country.id && d.resourceType === type,
      );
      if (capacity < 8 && !deal) return '';
      const route = tradeRoute(game, nation, country.id),
        units = deal?.units ?? 0;
      const left = Math.max(0, capacity - committed);
      return `<article class="trade-row" data-exporter="${country.id}"><div><b>${escape(country.name)}</b><span class="trade-route" data-hint="${escape(route.reason || (route.routeType === 'LAND' ? '육로' : '해로'))}">${route.routeType === 'LAND' ? '↔' : '⚓'} ${Math.round((deal?.efficiency ?? route.efficiency) * 100)}%</span><small>잔여 ${left.toFixed(0)}</small></div><div class="trade-quantity"><button data-trade-exporter="${country.id}" data-trade-units="${Math.max(0, units - 8)}" aria-label="${escape(country.name)} 수입 감소" ${!units ? 'disabled' : ''}>−</button><output>${units}</output><button data-trade-exporter="${country.id}" data-trade-units="${units + 8}" aria-label="${escape(country.name)} 수입 증가" ${left < 8 || !route.efficiency ? 'disabled' : ''}>+</button>${deal ? `<small>⚙ ${deal.paidCivilianIC} · ¤ ${deal.paidCurrencyPerDay}/일</small>` : ''}</div></article>`;
    })
    .filter(Boolean)
    .join('');
  return `<label class="resource-filter">수입 자원<select id="resource-type">${RESOURCE_TYPES.map((r) => `<option value="${r}" ${r === type ? 'selected' : ''}>${RESOURCE_VISUALS[r].symbol} ${RESOURCE_VISUALS[r].name}</option>`).join('')}</select></label><p class="trade-price">8단위 · ⚙ 2 · ¤ 4/일</p>${rows || '<p class="empty-state">수출 가능한 국가가 없습니다.</p>'}`;
}
