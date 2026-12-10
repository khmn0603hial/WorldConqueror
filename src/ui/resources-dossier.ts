import { cashGate } from './cash-feedback';
import { billPrice, feeCost, priceMultiplier } from '../engine/treasury';
import { updateMarkup } from './update-markup';
import { convoyUsage } from '../engine/resource-routes';
import { maintenancePerDay } from '../engine/treasury';
import { productionPlan } from '../engine/production';
import type { UiContext } from './context';
import { RESOURCE_TYPES, RESOURCE_VISUALS, TRADE_LAWS } from '../data/resources';
import type { TradeLaw } from '../types/resources';
import {
  calculateNationalResources,
  currencyIncome,
  effectiveTradeDeals,
  tradeCivilianIC,
} from '../engine/resources';
import { resourceMarket } from './resource-market';
import { icon } from './icons';
export function resourcesDossier() {
  return `<section id="resources-panel" class="resources-dossier"><h2>${icon('resources')} 자원 · 무역</h2><div id="resource-ledger"></div><div id="resource-treasury"></div><section><h3>${icon('lever')} 무역 법안</h3><div id="resource-laws"></div></section><section><h3>${icon('globe')} 해외 수입</h3><div id="resource-market"></div></section></section>`;
}
export function refreshResourcesDossier(ctx: UiContext) {
  if (ctx.ui.tab !== 'resources' || !ctx.construction.nationId) return;
  const root = document.querySelector('#resources-panel');
  if (!root) return;
  const game = ctx.construction.resourceGame,
    id = ctx.construction.nationId;
  const convoy = convoyUsage(game, id);
  const nation = game.resources.nations[id],
    ledger = calculateNationalResources(id, game);
  const productionUse = game.construction.production?.lines.some((l) => l.nationId === id)
    ? productionPlan(id, game, game.construction.production).consumed
    : undefined;
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`;
  updateMarkup(
    root.querySelector('#resource-ledger')!,
    `<div class="ledger-head"><span>/일</span><span>생산</span><span>증산</span><span>수출</span><span>수입</span><span>일반 소모</span><span class="ration-cell">군량미</span><span>순수지</span></div>${RESOURCE_TYPES.map(
      (type) => {
        const use = productionUse?.[type] ?? 0;
        const row = {
            ...ledger[type],
            net: ledger[type].net - use,
            consumption: ledger[type].consumption + use,
          },
          v = RESOURCE_VISUALS[type];
        const stock = nation.stockpile[type] ?? 0;
        const days = row.net < 0 && stock !== null ? `${(stock / -row.net).toFixed(1)}일` : '충족';
        const fill =
          stock === null ? 0 : Math.min(100, (stock / Math.max(1, row.consumption * 30)) * 100);
        const military = row.militaryRations ?? 0;
        return `<div class="ledger-row" data-resource="${type}"><span class="resource-symbol" data-hint="${v.name}" style="color:${v.color}">${icon(type.toLowerCase())}</span><span>${(row.base + row.bonus).toFixed(1)}</span><span>${signed(row.bonus)}</span><span>−${row.exports.toFixed(0)}</span><span>+${row.imports.toFixed(0)}</span><span>−${(row.consumption - military).toFixed(0)}</span><span class="ration-cell">${type === 'RATIONS' ? signed(-military) : '—'}</span><b class="${row.net < 0 ? 'negative' : 'positive'}">${signed(row.net)}</b></div>${stock === null ? '' : `<div class="stockpile ${!stock && row.net < 0 ? 'depleted' : ''}"><span>${v.name} ${stock.toFixed(0)} · ${!stock && row.net < 0 ? '고갈' : days}</span><meter min="0" max="100" value="${fill}" aria-label="${v.name} 비축 잔여량"></meter></div>`}`;
      },
    ).join('')}`,
  );
  const deals = effectiveTradeDeals(game),
    payments = deals.reduce(
      (sum, d) =>
        sum +
        (d.exporterId === id ? 1 : d.importerId === id ? -1 : 0) * d.paidCurrencyPerDay * d.efficiency,
      0,
    );
  updateMarkup(
    root.querySelector('#resource-treasury')!,
    `<div class="resource-wallet">${icon('currency')}<b>${Math.floor(nation.treasury)}</b><span>${signed(currencyIncome(id, game) + payments - maintenancePerDay(game.construction, id))}/일</span></div><p>⚙ 무역 ${tradeCivilianIC(game.resources, id)} · ⚓ 수송선 가용 ${convoy.free}/${convoy.total} · 무역 ${convoy.used}</p>`,
  );
  const laws = root.querySelector<HTMLElement>('#resource-laws')!;
  const bill = game.construction.politics?.[id]?.bill;
  const lawKey = JSON.stringify([
    nation.law,
    bill?.category,
    bill?.law,
    Math.min(3, Math.floor(nation.treasury / (300 * priceMultiplier(game.construction, id)))),
    priceMultiplier(game.construction, id),
  ]);
  if (laws.dataset.law !== lawKey) {
    laws.dataset.law = lawKey;
    laws.innerHTML = (Object.keys(TRADE_LAWS) as TradeLaw[])
      .map((law) => {
        const l = TRADE_LAWS[law];
        const cost = billPrice(game.construction, id, { category: 'trade', law });
        return `<button data-hint="심의 7일 · 과반 51석 · 산출량의 ${l.exportShare * 100}% 수출" data-trade-law="${law}" ${cashGate(cost, nation.treasury, !!bill || law === nation.law)} aria-pressed="${nation.law === law}"><b>${l.name}${law === nation.law ? '' : ` · ¤${cost.toFixed(1)}`}</b>${bill?.category === 'trade' && bill.law === law ? '<small>의회 심의 중</small>' : ''}<span>수출 ${l.exportShare * 100}%</span><small>건설 +${l.construction * 100}% · 생산 +${l.production * 100}%</small></button>`;
      })
      .join('');
  }
  const market = root.querySelector<HTMLElement>('#resource-market')!;
  const key = JSON.stringify([
    ctx.ui.resourceType,
    feeCost(game.construction, id, 'trade').toFixed(1),
    Math.floor(game.construction.tick / 4),
    game.resources.deals,
    Object.entries(game.resources.nations).map(([id, n]) => [
      id,
      n.law,
      n.convoys,
      n.seaEfficiency,
      n.atWarWith,
    ]),
    game.construction.nextId,
  ]);
  if (market.dataset.key !== key) {
    market.dataset.key = key;
    const open = market.querySelector('details')?.open;
    updateMarkup(market, resourceMarket(ctx));
    if (open) market.querySelector('details')!.open = true;
  }
}
