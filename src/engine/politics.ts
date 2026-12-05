import {
  billVotes,
  chamber,
  coalitionSeats,
  CONCESSIONS,
  concessionLock,
  election,
  evaluateBillVotes,
  scenarioRuling,
} from './parliament.ts';
import type { ConcessionType } from '../types/parliament';
import { historicalSupport } from '../data/historical-support.ts';
import type { Bill, PoliticsState } from '../types/politics';
import type { ConstructionState } from '../types/construction';
import { economyLock, economyLaws, setEconomyLaw } from './economy.ts';
import { TRADE_LAWS } from '../data/resources.ts';
export const parties = ['공산·사회주의', '자유·사민주의', '보수·왕당파', '파시스트'];
export const seats = [15, 35, 35, 15];
export function initialPopularity(id: string): number[] {
  if (id === 'SOV') return [100, 0, 0, 0];
  const source = historicalSupport[id] ?? seats;
  const sum = source.reduce((a, b) => a + b, 0);
  return source.map((n) => (100 * n) / sum);
}
export const initialPolitics = (id = ''): PoliticsState => ({
  popularity: initialPopularity(id),
  supportVersion: 1,
  power: 20,
  legitimacy: 75,
  coalition: [],
  militancy: [0, 0, 0, 0],
});
export const partyVotes = billVotes;
export function calculateBillSupport(p: PoliticsState, war: boolean) {
  return evaluateBillVotes(p, war).total;
}
const put = (s: ConstructionState, id: string, p: PoliticsState): ConstructionState => ({
  ...s,
  politics: { ...s.politics, [id]: p },
});
const war = (s: ConstructionState, id: string) => !!s.resources?.nations[id]?.atWarWith.length;
export function proposeBill(
  s: ConstructionState,
  id: string,
  target:
    | Omit<Extract<Bill, { category: 'economy' }>, 'ticks' | 'lobby'>
    | Omit<Extract<Bill, { category: 'trade' }>, 'ticks' | 'lobby'>
    | Omit<Extract<Bill, { category: 'security' }>, 'ticks' | 'lobby'>
    | Omit<Extract<Bill, { category: 'enabling' }>, 'ticks' | 'lobby'>,
) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (p.bill) return s;
  if (
    target.category === 'economy' &&
    (!Object.hasOwn(economyLaws, target.law) || economyLock(s, id, target.law))
  )
    return s;
  if (target.category === 'trade' && !Object.hasOwn(TRADE_LAWS, target.law)) return s;
  const rulingBloc = p.rulingBloc ?? scenarioRuling[id] ?? 1;
  const c = chamber(p);
  if (target.category === 'enabling' && (p.parliamentAbolished || coalitionSeats(p, id) < 65)) return s;
  if (
    target.category === 'security' &&
    (target.law === 'CONSCRIPTION'
      ? c.conscription
      : target.law !== 'BAN_PARTY' ||
        target.party === undefined ||
        !Number.isInteger(target.party) ||
        target.party < 0 ||
        target.party > 3 ||
        target.party === rulingBloc ||
        c.banned.includes(target.party))
  )
    return s;
  const coalition = p.coalition.filter(
    (i) =>
      !(i === 1 && ['CLOSED_ECONOMY', 'TOTAL_MOB', 'ENABLING_ACT'].includes(target.law)) &&
      !(i === 0 && target.law === 'FREE_TRADE') &&
      !(i === 3 && target.law === 'CIVILIAN') &&
      target.party !== i,
  );
  const proposed = {
    ...p,
    rulingBloc,
    coalition,
    parliament:
      coalition.length < p.coalition.length
        ? { ...c, nextElection: Math.min(c.nextElection, s.tick + 28) }
        : c,
    result: undefined,
    bill: { ...target, ticks: 28, lobby: 0 },
  };
  return p.parliamentAbolished ? finish(s, id, proposed, true) : put(s, id, proposed);
}
function finish(s: ConstructionState, id: string, p: PoliticsState, approved: boolean) {
  const bill = p.bill!;
  let next = s,
    applied = false;
  if (approved && bill.category === 'economy') {
    next = setEconomyLaw(s, id, bill.law);
    applied = next !== s;
  }
  if (approved && bill.category === 'trade' && s.resources?.nations[id]) {
    next = {
      ...s,
      resources: {
        ...s.resources,
        nations: { ...s.resources.nations, [id]: { ...s.resources.nations[id], law: bill.law } },
      },
    };
    applied = true;
  }
  if (approved && bill.category === 'security') {
    const c = chamber(p);
    if (bill.law === 'CONSCRIPTION') p = { ...p, parliament: { ...c, conscription: true } };
    else if (bill.party !== undefined) {
      p = {
        ...p,
        coalition: p.coalition.filter((i) => i !== bill.party),
        parliament: { ...c, banned: [...c.banned, bill.party] },
      };
      p = { ...p, parliament: election(p, s.tick) };
    }
    applied = true;
  }
  if (approved && bill.category === 'enabling') {
    p = { ...p, parliamentAbolished: true };
    applied = true;
  }
  return put(next, id, { ...p, bill: undefined, result: applied ? '법안 통과' : '법안 부결' });
}
export function parliamentAction(s: ConstructionState, id: string, action: string) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (p.parliamentAbolished) return s;
  if (action === 'lobby' && p.bill && p.power >= 10 && p.bill.lobby < chamber(p).independentSeats)
    return put(s, id, {
      ...p,
      power: p.power - 10,
      bill: { ...p.bill, lobby: Math.min(chamber(p).independentSeats, p.bill.lobby + 3) },
    });
  if (action.startsWith('concession:') && p.bill) {
    const kind = action.slice(11) as ConcessionType;
    if (!Object.hasOwn(CONCESSIONS, kind) || concessionLock(p, kind, war(s, id), s.tick)) return s;
    const c = chamber(p);
    return put(s, id, {
      ...p,
      bill: { ...p.bill, concessions: [...(p.bill.concessions ?? []), kind] },
      parliament: { ...c, concessions: { ...c.concessions, [kind]: s.tick + 120 } },
    });
  }
  if (action === 'decree' && p.bill && p.bill.category !== 'enabling')
    return finish(
      s,
      id,
      {
        ...p,
        legitimacy: Math.max(0, p.legitimacy - 15),
        militancy: p.militancy.map((m, i) =>
          Math.min(100, m + (partyVotes(p, p.bill!, war(s, id))[i] ? 0 : 12)),
        ),
      },
      true,
    );
  if (/^coalition[0-3]$/.test(action)) {
    const i = Number(action.slice(-1));
    const c = chamber(p);
    if (c.banned.includes(i) || i === (p.rulingBloc ?? scenarioRuling[id] ?? 1)) return s;
    const leaves = p.coalition.includes(i);
    return put(s, id, {
      ...p,
      parliament: leaves ? { ...c, nextElection: Math.min(c.nextElection, s.tick + 28) } : c,
      coalition: p.coalition.includes(i) ? p.coalition.filter((n) => n !== i) : [...p.coalition, i],
    });
  }
  return s;
}
export function processPoliticsTick(s: ConstructionState, id: string) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  const stress =
    Math.max(0, (s.nations[id]?.unemployment ?? 0) - 15) + (s.economy?.[id]?.inflation ?? 0) * 0.15;
  const popularity = p.popularity ?? initialPopularity(id);
  const shift = Math.min(popularity[1], popularity[2], stress * 0.002);
  let next: PoliticsState = {
    ...p,
    power: Math.min(500, p.power + 0.25),
    popularity: p.regional
      ? popularity
      : popularity.map((v, i) => v + ([0, 3].includes(i) ? shift : -shift)),
  };
  if (next.regional && shift > 0) {
    next = { ...next, popularity: popularity.map((v, i) => v + ([0, 3].includes(i) ? shift : -shift)) };
  }
  if (!p.parliamentAbolished && s.tick >= chamber(p).nextElection)
    next = { ...next, parliament: election(next, s.tick) };
  if (!p.bill) return put(s, id, next);
  if (p.bill.ticks <= 1) return finish(s, id, next, calculateBillSupport(next, war(s, id)) >= 51);
  return put(s, id, { ...next, bill: { ...p.bill, ticks: p.bill.ticks - 1 } });
}

export const PARTY_COLORS = ['#b85e52', '#588bb7', '#aea05f', '#686573'];
