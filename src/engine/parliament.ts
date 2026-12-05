import type { ConstructionState } from '../types/construction';
import type { Bill, PoliticsState } from '../types/politics';
import type { ConcessionType, Parliament } from '../types/parliament';
export const ELECTION_TICKS = 4 * 365 * 4;
export const INDEPENDENT_SEATS = 10;
export const CONCESSIONS = {
  WELFARE_SUBSIDY: { name: '복지 양보', party: 1, effect: '30일 동안 소비재 배정 +5%p' },
  TAX_CUT: { name: '재계 감세', party: 2, effect: '30일 동안 건설 속도 −10%' },
  MILITARY_BUDGET: { name: '군부 예산', party: 3, effect: '30일 동안 군수 생산 유지비 +50%' },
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
export function billVotes(p: PoliticsState, b: Bill, war: boolean, ruling = p.rulingBloc ?? 1) {
  const controlled = ['WAR_ECONOMY', 'TOTAL_MOB', 'CLOSED_ECONOMY'].includes(b.law);
  const preferences = [
    controlled,
    ['CIVILIAN', 'FREE_TRADE'].includes(b.law) || (war && b.law === 'WAR_ECONOMY'),
    ['PARTIAL_MOB', 'LIMITED_EXPORTS', 'CONSCRIPTION'].includes(b.law),
    controlled || b.category === 'security',
  ];
  const c = chamber(p);
  return preferences.map(
    (yes, i) =>
      !c.banned.includes(i) &&
      b.party !== i &&
      (yes ||
        i === ruling ||
        p.coalition.includes(i) ||
        b.concessions?.some((k) => CONCESSIONS[k].party === i)),
  );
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
