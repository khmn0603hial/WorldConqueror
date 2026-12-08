import { subjectTrade } from '../data/subjects';
import type { UiContext } from './context';
import {
  RESOURCE_TYPES,
  RESOURCE_VISUALS,
  TRADE_LAWS,
  TRADE_PRICE,
  FOOD_IMPORT_MULTIPLIER,
} from '../data/resources';
import {
  allDomesticResources,
  effectiveTradeDeals,
  resourceOutputMultiplier,
} from '../engine/resources';
import { feeCost } from '../engine/treasury';
import { tradeRoute } from '../engine/resource-routes';
import { escape, icon } from './icons';
export function resourceMarket(ctx: UiContext) {
  const game = ctx.construction.resourceGame,
    nation = ctx.construction.nationId!;
  const production = allDomesticResources(game);
  const contractFee = feeCost(game.construction, nation, 'trade').toFixed(1);
  const importHint = `${ctx.ui.resourceType === 'RATIONS' ? `식량 실제 입고 ×${FOOD_IMPORT_MULTIPLIER} · ` : ''}계약 기준 자원 ${TRADE_PRICE.units}단위 · 민간공장 ${TRADE_PRICE.civilianFactories} · 계약 ¤${contractFee} · ¤${TRADE_PRICE.currencyPerDay}/일 · 해로는 수송선 1척`;
  const type = ctx.ui.resourceType,
    deals = effectiveTradeDeals(game);
  const rows = ctx.world.countries
    .filter((c) => c.id !== nation && game.resources.nations[c.id])
    .flatMap((country) => {
      const free = subjectTrade(nation, country.id, game.construction.army);
      const domestic = production[country.id];
      if (!domestic) return [];
      const capacity =
        (domestic.base[type] + domestic.bonus[type]) *
        TRADE_LAWS[game.resources.nations[country.id].law].exportShare *
        resourceOutputMultiplier(game, country.id);
      const committed = game.resources.deals
        .filter((d) => d.exporterId === country.id && d.resourceType === type)
        .reduce((sum, d) => sum + d.units, 0);
      const deal = deals.find(
        (d) => d.importerId === nation && d.exporterId === country.id && d.resourceType === type,
      );
      const stock = game.resources.nations[country.id].stockpile[type];
      if (!(domestic.base[type] + domestic.bonus[type] > 0 || (stock ?? 0) > 0 || deal)) return [];
      const route = tradeRoute(game, nation, country.id),
        units = deal?.units ?? 0;
      const left = stock === 0 ? 0 : Math.max(0, capacity - committed);
      const html = `<article class="trade-row" data-exporter="${country.id}"><div><b>${escape(country.name)}</b><span class="trade-route" data-hint="${escape(route.reason || (route.routeType === 'LAND' ? '육로' : '해로'))}">${route.routeType === 'LAND' ? '↔' : '⚓'} ${Math.round((deal?.efficiency ?? route.efficiency) * 100)}%</span>${free ? '<small>무역비 무료</small>' : ''}<small>수출 여유 ${left.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}</small></div><div class="trade-quantity"><button data-trade-exporter="${country.id}" data-trade-units="${Math.max(0, units - 8)}" data-hint="8단위 감소 · 배정 공장과 수송선 반환" aria-label="${escape(country.name)} 수입 감소" ${!units ? 'disabled' : ''}>−</button><output>${units}</output><button data-trade-exporter="${country.id}" data-trade-units="${units + 8}" data-hint="${escape(route.reason || (free ? '종속국 무역 · 계약 및 유지비 무료' : importHint))}" aria-label="${escape(country.name)} 수입 증가" ${left < 8 || !route.efficiency ? 'disabled' : ''}>+</button>${deal ? `<small>⚙ ${deal.paidCivilianIC} · ¤ ${deal.paidCurrencyPerDay}/일</small>` : ''}</div></article>`;
      return [{ left, name: country.name, html }];
    })
    .sort((a, b) => b.left - a.left || a.name.localeCompare(b.name, 'ko'))
    .map((row) => row.html)
    .join('');
  const contracts = deals
    .filter((d) => d.importerId === nation)
    .map(
      (d) =>
        `<article class="trade-row"><b>${escape(ctx.index.countries.get(d.exporterId)?.name ?? d.exporterId)}</b> ${icon(d.resourceType.toLowerCase())} ${d.units}<button data-trade-exporter="${d.exporterId}" data-trade-resource="${d.resourceType}" data-trade-units="0">수입 취소</button></article>`,
    )
    .join('');
  return `<section class="resource-contracts"><h3>수입 중인 국가</h3>${contracts || '<p>수입 계약 없음</p>'}</section>
    <div class="resource-picks" role="group" aria-label="수입 품목">${RESOURCE_TYPES.map(
      (r) =>
        `<button data-resource-pick="${r}" title="${RESOURCE_VISUALS[r].name}" aria-label="${RESOURCE_VISUALS[r].name}" aria-pressed="${r === type}">${icon(r.toLowerCase())}</button>`,
    ).join('')}</div>
    <p class="trade-price">8단위 · ⚙ 2 · ¤ ${TRADE_PRICE.currencyPerDay}/일 · 계약 ¤ ${contractFee} · 해로 ⚓ 1</p>${rows || '<p class="empty-state">수출 가능한 국가가 없습니다.</p>'}`;
}
