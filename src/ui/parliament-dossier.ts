import { partyRelations } from './party-relations';
import { billTraits, coalitionLock, coalitionRuling, relation } from '../engine/coalitions';
import { economyLock } from '../engine/economy';
import type { UiContext } from './context';
import { parties, PARTY_COLORS, initialPolitics } from '../engine/politics';
import {
  chamber,
  coalitionSeats,
  CONCESSIONS,
  concessionLock,
  evaluateBillVotes,
} from '../engine/parliament';
import { economyLaws } from '../engine/economy';
import { rulingBloc } from '../engine/regional-politics';
import { TRADE_LAWS } from '../data/resources';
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
        : bill.category === 'enabling'
          ? '전권위임법'
          : bill.law === 'CONSCRIPTION'
            ? '징병제 확대'
            : `${parties[bill.party ?? 0]} 불법화`;
  const enactHint = '여당·연정 65석 이상 · 통과 시 의회 해산 및 이후 법안 즉시 발효';
  return `<h3 data-parliament-view>의석 100석</h3><svg class="hemicycle" viewBox="0 0 276 146" role="img" aria-label="의회 100석">${chart}</svg>
    <p>정기·조기 총선까지 ${Math.max(0, Math.ceil((c.nextElection - state.tick) / 4))}일</p>
    <p>${bill ? `${pending} · ${(bill.ticks / 4).toFixed(1)}일 · 찬성 ${total}/51석` : (p.result ?? '심의 중인 법안 없음')}</p>
    ${
      bill
        ? `<progress max="28" value="${28 - bill.ticks}"></progress><div class="parliament-actions"><button data-parliament="lobby" data-hint="정치력 10 · 남은 무소속 의원 중 최대 3석 확보" ${p.power < 10 || lobbying >= c.independentSeats ? 'disabled' : ''}>무소속 로비 +${Math.min(3, c.independentSeats - lobbying)}석</button>
      ${(Object.keys(CONCESSIONS) as (keyof typeof CONCESSIONS)[])
        .map((kind) => {
          const item = CONCESSIONS[kind],
            lock = concessionLock(p, kind, war, state.tick);
          return `<button data-parliament="concession:${kind}" data-hint="${escape(item.effect + (lock ? ' · ' + lock : ''))}" ${lock ? 'disabled' : ''}>${item.name}${lock ? '' : ` +${seats[item.party]}석`}</button>`;
        })
        .join('')}
      <button class="decree-warning" data-parliament="decree" data-hint="정당성 −15 · 반대 정당 거리 무장 +12 · 전권위임법에는 사용 불가" ${bill.category === 'enabling' ? 'disabled' : ''}>긴급 칙령</button></div>`
        : ''
    }
    <button data-special-bill="ENABLING_ACT" data-hint="${enactHint}" ${bill || coalitionSeats(p, id) < 65 ? 'disabled' : ''}>전권위임법 상정 · ${coalitionSeats(p, id)}/65석</button>

    <div class="party-seats">${labels
      .map((label, i) => {
        const lock = i < 4 ? coalitionLock(p, id, i, state.tick) : '';
        const value = i < 4 ? relation(p, coalitionRuling(p, id), i) : 0;
        const trait = billTraits(bill)[i] ?? 0;
        const hint =
          lock ||
          (p.coalition.includes(i)
            ? '연정 탈퇴 · 7일 뒤 조기 총선'
            : `관계 ${value.toFixed(1)} · 법안 성향 ${trait >= 0 ? '+' : ''}${trait} · 합계 +1 이상이면 승낙`);
        return `<p><i style="background:${colors[i]}"></i> ${label} · <b>${seats[i]}석</b>
      ${i < 4 ? ` · 거리 무장 ${p.militancy[i]} <button data-parliament="coalition${i}" data-hint="${escape(hint)}" ${lock ? 'disabled' : ''}>${p.coalition.includes(i) ? '연정 해제' : '연정 제안'}</button>` : ''}</p>`;
      })
      .join('')}</div>
    ${billDocket(ctx, id, p)}${partyRelations(p)}`;
}
function securityBills(p: ReturnType<typeof initialPolitics>, id: string) {
  const c = chamber(p);
  const ruling = p.rulingBloc ?? { SOV: 0, ITA: 3, USA: 2, FRA: 2 }[id] ?? 1;
  return `<details><summary>병역·치안 법안</summary><button data-special-bill="CONSCRIPTION" data-hint="심의 7일 · 징병 확대 상태 활성화" ${p.bill || c.conscription ? 'disabled' : ''}>${c.conscription ? '징병제 확대 시행 중' : '징병제 확대'}</button>
    ${parties.map((name, i) => (i === ruling ? '' : `<button data-special-bill="BAN_PARTY" data-party="${i}" data-hint="심의 7일 · 통과 시 해당 정당의 의석을 재배분" ${p.bill || c.banned.includes(i) ? 'disabled' : ''}>${name} ${c.banned.includes(i) ? '불법화됨' : '불법화'}</button>`)).join('')}</details>`;
}

function billDocket(ctx: UiContext, id: string, p: ReturnType<typeof initialPolitics>) {
  const state = ctx.construction.state;
  const economy = (Object.keys(economyLaws) as (keyof typeof economyLaws)[])
    .filter((law) => state.economy?.[id]?.law !== law && !economyLock(state, id, law))
    .map(
      (law) =>
        `<button data-economy-law="${law}" data-hint="경제 동원법 · ${p.parliamentAbolished ? '즉시 발효' : '7일 심의'}" ${p.bill ? 'disabled' : ''}>${economyLaws[law].name}</button>`,
    );
  const trade = (Object.keys(TRADE_LAWS) as (keyof typeof TRADE_LAWS)[])
    .filter((law) => state.resources?.nations[id]?.law !== law)
    .map(
      (law) =>
        `<button data-trade-law="${law}" data-hint="무역 법안 · ${TRADE_LAWS[law].exportShare * 100}% 수출" ${p.bill ? 'disabled' : ''}>${TRADE_LAWS[law].name}</button>`,
    );
  return `<section class="bill-docket"><h3>발의 가능 법안</h3>${p.bill ? '<p>현재 법안 심의 종료 후 발의</p>' : ''}<div>${[...economy, ...trade].join(' ')}</div>${securityBills(p, id)}</section>`;
}
