import type { ConstructionState } from '../types/construction';
import type { Bill, BillProposal, PoliticsState } from '../types/politics';
import type { ConcessionType, Parliament } from '../types/parliament';
export const ELECTION_TICKS = 4 * 365 * 4;
export const LOBBY_COST = 300;
export function billCost(bill: BillProposal) {
  if (bill.category === 'enabling' || bill.law === 'TOTAL_MOB') return 300;
  if (
    bill.law === 'WAR_ECONOMY' ||
    bill.law === 'BAN_PARTY' ||
    bill.law === 'CLOSED_ECONOMY' ||
    bill.category === 'foreign'
  )
    return 225;
  return 150;
}
export const MAX_POLITICAL_POWER = 1000;
export const INDEPENDENT_SEATS = 10;
export const CONCESSIONS = {
  WELFARE_SUBSIDY: { name: '복지 양보', party: 1, effect: '30일 동안 소비재 배정 +0.5%p' },
  TAX_CUT: { name: '재계 감세', party: 2, effect: '30일 동안 건설 속도 −1%' },
  MILITARY_BUDGET: { name: '군부 예산', party: 3, effect: '30일 동안 군수 생산 유지비 +5%' },
};
export const scenarioRuling: Record<string, number> = {
  SOV: 0,
  ITA: 3,
  USA: 2,
  FRA: 2,
  JPN: 1,
  GBR: 1,
  GER: 1,
};
export function chamber(p: PoliticsState): Parliament {
  return (
    p.parliament ?? {
      partySeats: [14, 31, 31, 14],
      independentSeats: INDEPENDENT_SEATS,
      nextElection: ELECTION_TICKS,
      banned: [],
      conscription: false,
      concessions: {},
    }
  );
}
export function election(p: PoliticsState, tick: number): Parliament {
  const c = chamber(p),
    available = 100 - c.independentSeats;
  let weights = (p.popularity ?? [15, 35, 35, 15]).map((v, i) => (c.banned.includes(i) ? 0 : v));
  if (!weights.some(Boolean)) weights = weights.map((_, i) => (c.banned.includes(i) ? 0 : 1));
  const sum = weights.reduce((a, b) => a + b, 0);
  const quota = weights.map((v) => (available * v) / sum),
    partySeats = quota.map(Math.floor);
  const order = quota
    .map((v, i) => ({ i, remainder: v - partySeats[i] }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  const left = available - partySeats.reduce((a, b) => a + b, 0);
  for (const entry of order.slice(0, left)) partySeats[entry.i]++;
  return { ...c, partySeats, nextElection: tick + ELECTION_TICKS };
}
export function coalitionSeats(p: PoliticsState, id: string) {
  const ruling = p.rulingBloc ?? scenarioRuling[id] ?? 1;
  return chamber(p).partySeats.reduce(
    (sum, n, i) => sum + (i === ruling || p.coalition.includes(i) ? n : 0),
    0,
  );
}
export function billPositions(p: PoliticsState, b: Bill, war: boolean, ruling = p.rulingBloc ?? 1) {
  const controlled = ['WAR_ECONOMY', 'TOTAL_MOB', 'CLOSED_ECONOMY'].includes(b.law);
  const preferences = [
    controlled,
    ['CIVILIAN', 'FREE_TRADE'].includes(b.law) || (war && b.law === 'WAR_ECONOMY'),
    ['PARTIAL_MOB', 'LIMITED_EXPORTS', 'CONSCRIPTION'].includes(b.law),
    controlled || b.category === 'security',
  ];
  const c = chamber(p);
  const policyReasons = [
    '국가 통제와 자급 정책을 지지',
    b.law === 'WAR_ECONOMY' ? '전시 한정 동원을 지지' : '민수 경제와 자유 교역을 지지',
    '제한적 동원과 국내 산업 보호를 지지',
    '국가 통제와 군사·치안 강화를 지지',
  ];
  const opposition = [
    '국가 통제와 자급을 우선',
    '자유 교역·민수 경제와 의회 권한을 우선',
    '제한적 동원과 보호무역을 우선',
    '강한 동원과 군사·치안 강화를 우선',
  ];
  return preferences.map((preferred, i) => {
    if (c.banned.includes(i)) return { yes: false, reason: '불법화로 표결권 없음' };
    if (b.party === i) return { yes: false, reason: '이 법안의 불법화 대상' };
    if (i === ruling) {
      if (b.sponsor === undefined) return { yes: true, reason: '집권당 발의안' };
      return {
        yes: b.rulingVote === true,
        reason: b.rulingVote === undefined ? '미응답 · 반대로 집계' : '플레이어의 표결 지시',
      };
    }
    if (p.coalition.includes(i)) return { yes: true, reason: '연정 합의에 따라 지지' };
    if (b.concessions?.some((k) => CONCESSIONS[k].party === i))
      return { yes: true, reason: '정책 양보를 받아 이번 표결에 찬성' };
    if (b.category === 'tax') {
      if (b.civicSupport?.includes(i))
        return { yes: true, reason: '공익 · 국고와 필수 지출을 지킬 재원이 필요' };
      const taxPreference = b.law === 'HIGH' ? i === 0 : b.law === 'LOW' ? i === 1 || i === 2 : i === 2;
      return {
        yes: taxPreference,
        reason: taxPreference ? '당의 조세 정책에 부합' : '당의 조세 정책과 충돌',
      };
    }
    if (b.category === 'foreign') {
      const yes = i === 2 || i === 3;
      return {
        yes,
        reason: yes ? '군사 행동을 승인할 외교 명분을 지지' : '외교적 해결을 우선해 무력 사용에 반대',
      };
    }
    return { yes: preferred, reason: preferred ? policyReasons[i] : opposition[i] };
  });
}
export function billVotes(p: PoliticsState, b: Bill, war: boolean) {
  return billPositions(p, b, war).map((position) => position.yes);
}
export function evaluateBillVotes(p: PoliticsState, war: boolean) {
  const c = chamber(p);
  const votes = p.bill ? billVotes(p, p.bill, war) : [false, false, false, false];
  const lobbying = Math.min(c.independentSeats, p.bill?.lobby ?? 0);
  return {
    votes,
    lobbying,
    total: lobbying + c.partySeats.reduce((sum, n, i) => sum + (votes[i] ? n : 0), 0),
  };
}
export function concessionActive(state: ConstructionState, id: string, kind: ConcessionType) {
  return (state.politics?.[id]?.parliament?.concessions[kind] ?? 0) > state.tick;
}
export function concessionLock(p: PoliticsState, kind: ConcessionType, war: boolean, tick: number) {
  if (!p.bill) return '심의 중인 법안 필요';
  const party = CONCESSIONS[kind].party;
  if (!chamber(p).partySeats[party] || p.bill.party === party) return '협상 가능한 의석 없음';
  if (billVotes(p, p.bill, war)[party]) return '이미 찬성하는 정당';
  if ((chamber(p).concessions[kind] ?? 0) > tick) return '기존 양보가 진행 중';
  return '';
}

export function coalitionForBill(p: PoliticsState, target: BillProposal) {
  return p.coalition.filter(
    (i) =>
      !(i === 1 && ['CLOSED_ECONOMY', 'TOTAL_MOB', 'ENABLING_ACT'].includes(target.law)) &&
      !(i === 0 && target.law === 'FREE_TRADE') &&
      !(i === 3 && target.law === 'CIVILIAN') &&
      target.party !== i,
  );
}
