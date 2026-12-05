import { partyRelations } from './party-relations';
import { billTraits, coalitionLock, coalitionRuling, relation } from '../engine/coalitions';
import { economyLock } from '../engine/economy';
import type { UiContext } from './context';
import { parties, PARTY_COLORS, initialPolitics } from '../engine/politics';
import {
  billPositions,
  chamber,
  coalitionSeats,
  coalitionForBill,
  CONCESSIONS,
  LOBBY_COST,
  concessionLock,
  evaluateBillVotes,
} from '../engine/parliament';
import { economyLaws } from '../engine/economy';
import type { Bill, BillProposal, PoliticsState } from '../types/politics';
import { scrollRail } from './scroll-rails';
import { TRADE_LAWS } from '../data/resources';
import { TAX_POLICIES, taxPreferences } from '../engine/tax-policy';
import { billPrice, feeCost } from '../engine/treasury';
import { escape } from './icons';
export function parliamentDossier(ctx: UiContext, id: string) {
  const state = ctx.construction.state,
    p = state.politics?.[id] ?? initialPolitics(id);
  if (p.parliamentAbolished)
    return (
      '<h3>의회 해산</h3><p>새 법안은 표결 없이 발효됩니다.</p>' +
      billDocket(ctx, id, p) +
      partyRelations(p)
    );
  const c = chamber(p),
    bill = p.bill,
    war = !!state.resources?.nations[id]?.atWarWith.length;
  const treasury = state.resources?.nations[id]?.treasury ?? Infinity;
  const lobbyFee = feeCost(state, id, 'lobby');
  const actionFee = feeCost(state, id, 'politicalAction');
  const cost = bill ? billPrice(state, id, bill) : 0;
  const { votes, lobbying, total } = evaluateBillVotes(p, war);
  const labels = [...parties, '무소속'],
    colors = [...PARTY_COLORS, '#c5b9a6'];
  const seats = [...c.partySeats, c.independentSeats];
  const seatList = seats.flatMap((n, i) =>
    Array.from({ length: n }, (_, j) => ({ color: colors[i], yes: i === 4 ? j < lobbying : votes[i] })),
  );
  const rings = [16, 22, 28, 34];
  let index = 0;
  const chart = rings
    .map((count, ring) =>
      Array.from({ length: count }, (_, i) => {
        const radius = 58 + ring * 24,
          angle = (Math.PI * (i + 0.5)) / count,
          seat = seatList[index++];
        return `<circle cx="${138 - radius * Math.cos(angle)}" cy="${139 - radius * Math.sin(angle)}" r="4.5" fill="${seat.color}" stroke="${bill ? (seat.yes ? '#9de985' : '#e66f69') : '#211e19'}" stroke-width="1.5"/>`;
      }).join(''),
    )
    .join('');
  const pending = !bill
    ? ''
    : bill.category === 'economy'
      ? economyLaws[bill.law].name
      : bill.category === 'trade'
        ? TRADE_LAWS[bill.law].name
        : bill.category === 'tax'
          ? TAX_POLICIES[bill.law].name
          : bill.category === 'enabling'
            ? '전권위임법'
            : bill.law === 'CONSCRIPTION'
              ? '징병제 확대'
              : `${parties[bill.party ?? 0]} 불법화`;
  const proposal = p.aiProposal;
  const review = proposal
    ? `<section id="party-proposals"><h3>정당 발의 처리</h3><p>${parties[proposal.sponsor]} · ${TRADE_LAWS[proposal.law].name}</p>
    <button data-parliament="party-review" ${bill || treasury < billPrice(state, id, { category: 'trade', law: proposal.law }) ? 'disabled' : ''}>심의 회부 · ¤${billPrice(state, id, { category: 'trade', law: proposal.law }).toFixed(1)}</button>
    <button data-parliament="party-dismiss">반려</button></section>`
    : '';
  return `<h3 data-parliament-view>의석 100석</h3><svg class="hemicycle" viewBox="0 0 276 146" role="img" aria-label="의회 100석">${chart}</svg>
    ${review}<p>정기·조기 총선까지 ${Math.max(0, Math.ceil((c.nextElection - state.tick) / 4))}일</p>
    <p>${bill ? `<span tabindex="0" data-hint="${voteHint(p, bill, war)}">${pending}</span> · 통과 ¤${cost.toFixed(1)} · ${(bill.ticks / 4).toFixed(1)}일 · 찬성 ${total}/51석` : (p.result ?? '심의 중인 법안 없음')}</p>
    ${
      bill
        ? `<progress max="28" value="${28 - bill.ticks}"></progress><div class="parliament-actions"><button data-parliament="lobby" data-hint="정치력 ${LOBBY_COST} · 화폐 ${lobbyFee.toFixed(1)} · 남은 무소속 의원 중 최대 3석 확보" ${p.power < LOBBY_COST || treasury < lobbyFee || lobbying >= c.independentSeats ? 'disabled' : ''}>무소속 로비 +${Math.min(3, c.independentSeats - lobbying)}석 · 정치력 ${LOBBY_COST} · ¤${lobbyFee.toFixed(1)}</button>
      ${(Object.keys(CONCESSIONS) as (keyof typeof CONCESSIONS)[])
        .map((kind) => {
          const item = CONCESSIONS[kind],
            lock = concessionLock(p, kind, war, state.tick) || (treasury < actionFee ? '국고 부족' : '');
          return `<button data-parliament="concession:${kind}" data-hint="${escape(item.effect + (lock ? ' · ' + lock : ''))}" ${lock ? 'disabled' : ''}>${item.name} · ¤${actionFee.toFixed(1)}${lock ? '' : ` +${seats[item.party]}석`}</button>`;
        })
        .join('')}
      <button class="decree-warning" data-parliament="decree" data-hint="정당성 −15 · 반대 정당 거리 무장 +12 · 전권위임법에는 사용 불가" ${bill.category === 'enabling' || treasury < cost ? 'disabled' : ''}>긴급 칙령 · ¤${cost.toFixed(1)}</button></div>`
        : ''
    }
    <div class="party-seats">${labels
      .map((label, i) => {
        const lock =
          i < 4 ? coalitionLock(p, id, i, state.tick) || (treasury < actionFee ? '국고 부족' : '') : '';
        const value = i < 4 ? relation(p, coalitionRuling(p, id), i) : 0;
        const trait = billTraits(bill)[i] ?? 0;
        const hint =
          lock ||
          (p.coalition.includes(i)
            ? '연정 탈퇴 · 7일 뒤 조기 총선'
            : `관계 ${value.toFixed(1)} · 법안 성향 ${trait >= 0 ? '+' : ''}${trait} · 합계 +1 이상이면 승낙`);
        return `<p><i style="background:${colors[i]}"></i> ${label} · <b>${seats[i]}석</b>
      ${i < 4 ? ` · 거리 무장 ${p.militancy[i]} <button data-parliament="coalition${i}" data-hint="${escape(hint)}" ${lock ? 'disabled' : ''}>${p.coalition.includes(i) ? '연정 해제' : '연정 제안'} · ¤${actionFee.toFixed(1)}</button>` : ''}</p>`;
      })
      .join('')}</div>
    ${billDocket(ctx, id, p)}${partyRelations(p)}`;
}
function voteHint(p: PoliticsState, bill: Bill, war: boolean, summary = '') {
  if (p.parliamentAbolished) return escape(`${summary} · 표결 없이 즉시 발효`);
  return escape(
    [
      summary,
      ...billPositions(p, bill, war).map(
        ({ yes, reason }, i) => `${parties[i]} ${yes ? '찬성' : '반대'} · ${reason}`,
      ),
    ]
      .filter(Boolean)
      .join('\n'),
  );
}
function billDocket(ctx: UiContext, id: string, p: PoliticsState) {
  const state = ctx.construction.state;
  const war = !!state.resources?.nations[id]?.atWarWith.length;
  const c = chamber(p);
  const entry = (
    attributes: string,
    name: string,
    proposal: BillProposal,
    summary: string,
    locked = false,
  ) => {
    const preview = {
      ...p,
      coalition: coalitionForBill(p, proposal),
      rulingBloc: coalitionRuling(p, id),
    };
    const hint = voteHint(
      preview,
      {
        ...proposal,
        ticks: 28,
        lobby: 0,
        civicSupport: proposal.category === 'tax' ? taxPreferences(state, id, proposal.law) : undefined,
      },
      war,
      summary,
    );
    const cost = billPrice(state, id, proposal);
    const disabled = !!p.bill || locked || (state.resources?.nations[id]?.treasury ?? Infinity) < cost;
    return `<span data-hint="${hint}" ${disabled ? 'tabindex="0"' : ''}><button ${attributes} ${disabled ? 'disabled' : ''}>${name} · ¤${cost.toFixed(1)}</button></span>`;
  };
  const economy = (Object.keys(economyLaws) as (keyof typeof economyLaws)[])
    .filter((law) => state.economy?.[id]?.law !== law && !economyLock(state, id, law))
    .map((law) =>
      entry(
        `data-economy-law="${law}"`,
        economyLaws[law].name,
        { category: 'economy', law },
        '경제 동원법',
      ),
    );
  const trade = (Object.keys(TRADE_LAWS) as (keyof typeof TRADE_LAWS)[])
    .filter((law) => state.resources?.nations[id]?.law !== law)
    .map((law) =>
      entry(
        `data-trade-law="${law}"`,
        TRADE_LAWS[law].name,
        { category: 'trade', law },
        `시장 수출 ${TRADE_LAWS[law].exportShare * 100}%`,
      ),
    );
  const taxes = (Object.keys(TAX_POLICIES) as (keyof typeof TAX_POLICIES)[])
    .filter((law) => law !== (state.economy?.[id]?.taxLevel ?? 'STANDARD'))
    .map((law) =>
      entry(
        `data-tax-law="${law}"`,
        TAX_POLICIES[law].name,
        { category: 'tax', law },
        `민간 세입 ×${TAX_POLICIES[law].income}`,
      ),
    );
  const security = parties.flatMap((name, party) =>
    party === coalitionRuling(p, id) || c.banned.includes(party)
      ? []
      : [
          entry(
            `data-special-bill="BAN_PARTY" data-party="${party}"`,
            `${name} 불법화`,
            { category: 'security', law: 'BAN_PARTY', party },
            '통과 시 대상 정당 의석 재배분',
          ),
        ],
  );
  if (!c.conscription)
    security.unshift(
      entry(
        'data-special-bill="CONSCRIPTION"',
        '징병제 확대',
        { category: 'security', law: 'CONSCRIPTION' },
        '통과 시 징병 확대',
      ),
    );
  if (!p.parliamentAbolished)
    security.push(
      entry(
        'data-special-bill="ENABLING_ACT"',
        '전권위임법',
        { category: 'enabling', law: 'ENABLING_ACT' },
        `집권당·연정 ${coalitionSeats(p, id)}/65석 필요 · 통과 시 의회 해산`,
        coalitionSeats(p, id) < 65,
      ),
    );
  return `<section class="bill-docket"><h3>발의 가능 법안</h3>${p.bill ? '<p>현재 법안 심의 종료 후 발의</p>' : ''}<div class="scroll-region"><div id="bill-docket-list" class="rail-viewport">${[...economy, ...trade, ...taxes, ...security].join(' ')}</div>${scrollRail('bill-docket-list', '발의 가능 법안 스크롤')}</div></section>`;
}
