import {
  REGIONAL_ACTION_COST,
  ideologyOrigins,
  regionalActionLock,
  regionalProfile,
  rulingBloc,
} from '../engine/regional-politics';
import { politicalSupport } from './political-support';
import type { UiContext } from './context';
import {
  economyAllocation,
  economyLaws,
  economyLock,
  fiscalEffects,
  fiscalPolicies,
  initialEconomy,
} from '../engine/economy';
import { calculateBillSupport, initialPolitics, parties, partyVotes, seats } from '../engine/politics';
import { TRADE_LAWS } from '../data/resources';
import { escape } from './icons';
export function governmentPanel(ctx: UiContext, id: string, political: boolean) {
  const store = ctx.construction,
    s = store.state,
    p = s.politics?.[id] ?? initialPolitics(id),
    bill = p.bill;
  const pending = bill
    ? bill.category === 'economy'
      ? economyLaws[bill.law].name
      : TRADE_LAWS[bill.law].name
    : '';
  if (political) {
    const support = calculateBillSupport(p, !!s.resources?.nations[id]?.atWarWith.length);
    const votes = bill ? partyVotes(p, bill, !!s.resources?.nations[id]?.atWarWith.length) : [];
    let lobby = bill?.lobby ?? 0;
    const region = ctx.index.states.get(ctx.ui.stateId ?? '');
    const local = region?.controllerId === id && region.ownerId === id ? region : undefined;
    const profile = local && regionalProfile(s, local);
    const actions = (['march', 'uprising'] as const)
      .map((action) => {
        const lock = regionalActionLock(s, id, local, action);
        const label = action === 'march' ? '셔츠단 행진' : '공산주의 봉기';
        return `<button data-regional-action="${action}" ${lock ? 'disabled' : ''}>${label} · 정치력 ${REGIONAL_ACTION_COST[action]}</button>${lock ? `<small>${escape(lock)}</small>` : ''}`;
      })
      .join(' ');
    const regional =
      local && profile
        ? `<h3>${escape(local.name)}</h3><p>산업 시설 ${profile.factories}개 · 소요 위험 ${profile.risk.toFixed(1)}%</p>${politicalSupport(ctx, id, profile.popularity)}${actions}`
        : '<p>지도에서 자국 주를 선택하세요.</p>';
    const origins = ideologyOrigins(s, id, ctx.world.states);
    const labels = ['공산주의', '민주주의', '보수주의', '파시즘'];
    const originPanel = ctx.ui.originPanel
      ? `<section class="regional-origins" aria-label="발원지 설정"><h3>발원지 설정</h3>
      <p>${local ? `선택 주 · ${escape(local.name)}` : '지도에서 자국 주를 선택하세요.'}</p>
      ${labels
        .map(
          (label, i) => `<div><span>${label} · ${origins[i] ? escape(origins[i].name) : '미설정'}</span>
        <button data-set-origin="${i}" ${!local || local.id === origins[i]?.id ? 'disabled' : ''}>선택 주로 지정</button></div>`,
        )
        .join('')}</section>`
      : '';
    return `<h2>의회</h2>${politicalSupport(ctx, id)}<p>정당성 ${p.legitimacy}% · 정치력 ${p.power.toFixed(1)}</p>
      <p>집권 · ${parties[rulingBloc(s, id)]}</p>
      <button data-toggle-origins aria-expanded="${!!ctx.ui.originPanel}">발원지</button>
      ${originPanel}
      <section class="regional-politics">${regional}</section>
      <svg class="hemicycle" viewBox="0 0 240 125" role="img" aria-label="의회 100석">${Array.from(
        { length: 100 },
        (_, i) => {
          const radius = 45 + 15 * Math.floor(i / 20),
            angle = (Math.PI * ((i % 20) + 0.5)) / 20;
          const party = i < 15 ? 0 : i < 50 ? 1 : i < 85 ? 2 : 3;
          const yes = votes[party] || (bill && lobby-- > 0);
          return `<circle cx="${120 - radius * Math.cos(angle)}" cy="${119 - radius * Math.sin(angle)}" r="3" fill="${['#a4493d', '#52779a', '#827447', '#545049'][party]}" stroke="${bill ? (yes ? '#498832' : '#ac3830') : 'none'}"/>`;
        },
      ).join('')}</svg>
      <p>${bill ? `${pending} · ${(bill.ticks / 4).toFixed(1)}일 · 찬성 ${support}/51석` : (p.result ?? '심의 중인 법안 없음')}</p>
      ${bill ? `<progress max="28" value="${28 - bill.ticks}"></progress><button data-parliament="lobby" ${p.power < 10 ? 'disabled' : ''}>로비 +8석 · 정치력 10</button> <button data-parliament="decree">긴급 칙령 · 정당성 −15</button>` : ''}
      ${parties.map((party, i) => `<p>${party} · ${seats[i]}석 · 지지 ${(p.popularity?.[i] ?? seats[i]).toFixed(1)}% · 거리 무장 ${p.militancy[i]} <button data-parliament="coalition${i}" aria-pressed="${p.coalition.includes(i)}">${p.coalition.includes(i) ? '연정 해제' : '연정 구성'}</button></p>`).join('')}`;
  }
  const e = s.economy?.[id] ?? initialEconomy(id),
    a = economyAllocation(s, store.context, id),
    d = fiscalEffects(e);
  return `<h3>민수공장 배분</h3><p>소비재 ${a.goods} · 무역 ${a.trade} · 토목 ${a.works} · 동결 ${a.frozen} · 건설 ${a.available}/${a.total}</p>
    <div class="economy-bar">${[a.goods, a.trade, a.works, a.frozen, a.available].map((v, i) => `<i style="flex:${v};background-color:${['#79766d', '#d9af4d', '#8e7052', '#923e30', '#567445'][i]}"></i>`).join('')}</div>
    <p class="${(s.nations[id]?.unemployment ?? 0) >= 20 ? 'negative' : ''}">실업률 ${(s.nations[id]?.unemployment ?? 0).toFixed(1)}%</p><p class="${e.inflation >= 80 || e.crashTicks ? 'negative' : ''}">인플레이션 ${e.inflation.toFixed(1)}% ${e.crashTicks ? `· 재정 위기 ${(e.crashTicks / 4).toFixed(1)}일` : ''}</p>
    <h3>경제 동원법</h3>${(Object.keys(economyLaws) as (keyof typeof economyLaws)[])
      .map((k) => {
        const law = economyLaws[k],
          lock = economyLock(s, id, k);
        return `<button data-economy-law="${k}" aria-pressed="${e.law === k}" title="${escape(lock)}" ${lock || bill || e.law === k ? 'disabled' : ''}>${law.name} · 소비재 ${Math.round(law.goods * 100)}% · ${k === 'DEPRESSION' ? '건설 −25%' : `군수 건설 +${Math.round(law.military * 100)}%`}</button>${bill?.category === 'economy' && bill.law === k ? ' 의회 심의 중' : ''}`;
      })
      .join('')}
    <h3>재정 정책</h3>${(Object.keys(fiscalPolicies) as (keyof typeof fiscalPolicies)[]).map((k) => `<button data-fiscal-policy="${k}" aria-pressed="${e.policies.includes(k)}">${fiscalPolicies[k]} ${e.policies.includes(k) ? '켜짐' : '꺼짐'}</button>`).join('')}<p>일일 변화 · 실업률 ${(4 * d.unemployment).toFixed(2)}%p · 인플레이션 ${(4 * d.inflation).toFixed(2)}%p</p>`;
}
