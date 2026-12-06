import {
  REGIONAL_ACTION_COST,
  ideologyOrigins,
  regionalActionLock,
  regionalProfile,
  rulingBloc,
} from '../engine/regional-politics';
import { cashGate } from './cash-feedback';
import { resourceOutputMultiplier } from '../engine/resources';
import { TAX_POLICIES } from '../engine/tax-policy';
import { economyCharts } from './economy-charts';
import { billPrice, feeCost } from '../engine/treasury';
import { politicalSupport } from './political-support';
import type { UiContext } from './context';
import {
  economyAllocation,
  consumerGoodsShare,
  economyLaws,
  economyLock,
  fiscalEffects,
  fiscalPolicies,
  initialEconomy,
} from '../engine/economy';
import { initialPolitics, parties } from '../engine/politics';
import { parliamentDossier } from './parliament-dossier';
import { escape } from './icons';
export function governmentPanel(ctx: UiContext, id: string, political: boolean) {
  const store = ctx.construction,
    s = store.state,
    p = s.politics?.[id] ?? initialPolitics(id),
    bill = p.bill,
    treasury = s.resources?.nations[id]?.treasury ?? Infinity;
  if (political) {
    const region = ctx.index.states.get(ctx.ui.stateId ?? '');
    const local = region?.controllerId === id && region.ownerId === id ? region : undefined;
    const profile = local && regionalProfile(s, local);
    const actions = (['march', 'uprising'] as const)
      .map((action) => {
        const lock = regionalActionLock(s, id, local, action);
        const label = action === 'march' ? '셔츠단 행진' : '공산주의 봉기';
        return `<button data-regional-action="${action}" ${cashGate(feeCost(s, id, 'politicalAction'), treasury, !!lock && lock !== '국고 부족')}>${label} · 정치력 ${REGIONAL_ACTION_COST[action]} · ¤${feeCost(s, id, 'politicalAction').toFixed(1)}</button>${lock ? `<small>${escape(lock)}</small>` : ''}`;
      })
      .join(' ');
    const regional =
      local && profile
        ? `<h3>${escape(local.name)}</h3><p>산업 시설 ${profile.factories}개 · 소요 위험 ${profile.risk.toFixed(1)}%</p>${local.coreCountryIds.includes(id) ? politicalSupport(ctx, id, profile.popularity, local) : ''}${actions}`
        : '<p>지도에서 자국 주를 선택하세요.</p>';
    const origins = ideologyOrigins(s, id, ctx.world.states);
    const labels = ['공산주의', '민주주의', '보수주의', '파시즘'];
    const originPanel = ctx.ui.originPanel
      ? `<section class="regional-origins" aria-label="발원지"><h3>발원지</h3><p>국가중점으로 지정</p>
      ${labels.map((label, i) => `<p>${label} · ${origins[i] ? escape(origins[i].name) : '미설정'}</p>`).join('')}</section>`
      : '';
    return `<h2>의회</h2>${politicalSupport(ctx, id)}<p>정당성 ${p.legitimacy}% · 정치력 ${p.power.toFixed(1)}</p>
      <p>집권 · ${parties[rulingBloc(s, id)]}</p>
      <button data-toggle-origins aria-expanded="${!!ctx.ui.originPanel}">발원지</button>
      ${originPanel}
      <section class="regional-politics">${regional}</section>
      ${parliamentDossier(ctx, id)}`;
  }
  const e = s.economy?.[id] ?? initialEconomy(id),
    a = economyAllocation(s, store.context, id),
    d = fiscalEffects(e);
  return `<h3>민수공장 배분</h3><p>소비재 ${a.goods} (${(consumerGoodsShare(s, id) * 100).toFixed(1)}%) · 무역 ${a.trade} · 토목 ${a.works} · 동결 ${a.frozen} · 건설 ${a.available}/${a.total}</p>
    <div class="economy-bar">${[a.goods, a.trade, a.works, a.frozen, a.available].map((v, i) => `<i style="flex:${v};background-color:${['#79766d', '#d9af4d', '#8e7052', '#923e30', '#567445'][i]}"></i>`).join('')}</div>
    ${economyCharts(s, id, ctx.ui.economyChartRange ?? 60)}<p>현재 자원 생산량 · 기본 산출의 ${(resourceOutputMultiplier(store.resourceGame, id) * 100).toFixed(1)}%</p>${e.financialCrisis ? '<p class="negative">화폐 붕괴 · 긴급 결재 대기</p>' : e.crashTicks ? `<p class="negative">재정 위기 ${(e.crashTicks / 4).toFixed(1)}일</p>` : ''}
    <section id="tax-laws"><h3>세율</h3>
    ${(Object.keys(TAX_POLICIES) as (keyof typeof TAX_POLICIES)[])
      .map((level) => {
        const item = TAX_POLICIES[level];
        const active = level === (e.taxLevel ?? 'STANDARD');
        const cost = billPrice(s, id, { category: 'tax', law: level });
        const hint = `민간 세입 ×${item.income} · 소요 위험 목표 ${item.unrest > 0 ? '+' : ''}${item.unrest}%p · 일일 실업률 ${(item.unemployment * 4).toFixed(2)}%p 변동 요인`;
        return `<div><button data-tax-law="${level}" aria-pressed="${active}" data-hint="${hint}" ${cashGate(cost, treasury, active || !!bill)}>${item.name} ${active ? '· 시행 중' : `· ¤${cost.toFixed(1)}`}</button><small>${hint}</small></div>`;
      })
      .join('')}</section>
    <section id="economy-laws"><h3>경제 동원법</h3>${(
      Object.keys(economyLaws) as (keyof typeof economyLaws)[]
    )
      .map((k) => {
        const law = economyLaws[k],
          cost = billPrice(s, id, { category: 'economy', law: k }),
          lock = economyLock(s, id, k);
        return `<button data-economy-law="${k}" aria-pressed="${e.law === k}" data-hint="${escape(lock || (bill ? '다른 법안 심의 중' : '심의 7일 · 과반 51석'))} · 소비재 ${Math.round(law.goods * 100)}%" ${cashGate(cost, treasury, !!lock || !!bill || e.law === k)}>${law.name}${e.law === k ? ' · 시행 중' : ` · ¤${cost.toFixed(1)}`} · 소비재 ${Math.round(law.goods * 100)}% · ${k === 'DEPRESSION' ? '건설 −25%' : `군수 건설 +${Math.round(law.military * 100)}%`}</button>${bill?.category === 'economy' && bill.law === k ? ' 의회 심의 중' : ''}`;
      })
      .join('')}</section>
    <h3>재정 정책</h3>${(Object.keys(fiscalPolicies) as (keyof typeof fiscalPolicies)[]).map((k) => `<button data-hint="${{ PUBLIC_WORKS: '가용 공장의 20% 사용 · 실업률 감소', DEFICIT_BONDS: '건설·생산 +20% · 인플레이션 상승', AUSTERITY: '건설 −15% · 인플레이션 감소' }[k]}" data-fiscal-policy="${k}" ${e.policies.includes(k) ? '' : cashGate(feeCost(s, id, 'fiscalPolicy'), treasury)} aria-pressed="${e.policies.includes(k)}">${fiscalPolicies[k]} ${e.policies.includes(k) ? '해제' : ` · ¤${feeCost(s, id, 'fiscalPolicy').toFixed(1)}`}</button>`).join('')}<p>일일 변화 · 실업률 ${(4 * d.unemployment).toFixed(2)}%p · 인플레이션 ${(4 * d.inflation).toFixed(2)}%p</p>`;
}
