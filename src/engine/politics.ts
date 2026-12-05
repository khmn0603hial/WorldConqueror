import { billPrice, chargeFee, fees } from './treasury.ts';
import { nextPartyProposal } from './party-proposals.ts';
import { TAX_POLICIES, taxPreferences } from './tax-policy.ts';
import { applyCrisisChoice } from './economic-crises.ts';
import { EVENT_LIFETIME, isCrisisEvent } from '../types/political-events.ts';
import type { BillProposal } from '../types/politics';
import {
  announce,
  decideEvent,
  eventState,
  expireEvents,
  negotiate,
  updateRelations,
} from './coalitions.ts';
import {
  billVotes,
  billCost,
  chamber,
  coalitionForBill,
  LOBBY_COST,
  MAX_POLITICAL_POWER,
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
import { economyLock, economyLaws, initialEconomy, setEconomyLaw } from './economy.ts';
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
export function proposeBill(s: ConstructionState, id: string, target: BillProposal) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (p.bill) return s;
  const treasury = s.resources?.nations[id]?.treasury;
  if (treasury !== undefined && treasury + 1e-9 < billPrice(s, id, target)) return s;
  if (
    target.category === 'economy' &&
    (!Object.hasOwn(economyLaws, target.law) || economyLock(s, id, target.law))
  )
    return s;
  if (
    target.category === 'tax' &&
    (!Object.hasOwn(TAX_POLICIES, target.law) ||
      (s.economy?.[id]?.taxLevel ?? 'STANDARD') === target.law)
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
  const coalition = coalitionForBill(p, target);
  const proposed = {
    ...p,
    rulingBloc,
    coalition,
    parliament:
      coalition.length < p.coalition.length
        ? { ...c, nextElection: Math.min(c.nextElection, s.tick + 28) }
        : c,
    result: undefined,
    bill: {
      ...target,
      ticks: 28,
      lobby: 0,
      civicSupport: target.category === 'tax' ? taxPreferences(s, id, target.law) : undefined,
    },
  };
  return p.parliamentAbolished ? finish(s, id, proposed, true) : put(s, id, proposed);
}
function finish(s: ConstructionState, id: string, p: PoliticsState, approved: boolean) {
  const bill = p.bill!;
  const paid = approved ? chargeFee(s, id, 'legislation', billCost(bill) / fees.legislation) : s;
  if (!paid) return put(s, id, { ...p, bill: undefined, result: '법안 폐기 · 통과 비용 부족' });
  let next = paid,
    applied = false;
  if (approved && bill.category === 'economy') {
    next = setEconomyLaw(paid, id, bill.law);
    applied = next !== paid;
  }
  if (approved && bill.category === 'trade' && s.resources?.nations[id]) {
    next = {
      ...paid,
      resources: {
        ...paid.resources!,
        nations: { ...paid.resources!.nations, [id]: { ...paid.resources!.nations[id], law: bill.law } },
      },
    };
    applied = true;
  }
  if (approved && bill.category === 'tax') {
    next = {
      ...paid,
      economy: {
        ...paid.economy,
        [id]: { ...(paid.economy?.[id] ?? initialEconomy(id)), taxLevel: bill.law },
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
  return put(applied ? next : s, id, {
    ...p,
    bill: undefined,
    result: applied ? '법안 통과' : '법안 부결',
  });
}
export function parliamentAction(s: ConstructionState, id: string, action: string) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (p.parliamentAbolished) return s;
  if (p.aiProposal && action === 'party-dismiss') return put(s, id, { ...p, aiProposal: undefined });
  if (p.aiProposal && action === 'party-review') {
    const next = proposeBill(s, id, { category: 'trade', law: p.aiProposal.law });
    if (next === s) return s;
    return put(next, id, { ...next.politics![id], aiProposal: undefined });
  }
  if (
    action === 'lobby' &&
    p.bill &&
    p.power >= LOBBY_COST &&
    p.bill.lobby < chamber(p).independentSeats
  ) {
    const paid = chargeFee(s, id, 'lobby', 1);
    if (!paid) return s;
    return put(paid, id, {
      ...p,
      power: p.power - LOBBY_COST,
      bill: { ...p.bill, lobby: Math.min(chamber(p).independentSeats, p.bill.lobby + 3) },
    });
  }
  if (action.startsWith('concession:') && p.bill) {
    const kind = action.slice(11) as ConcessionType;
    if (!Object.hasOwn(CONCESSIONS, kind) || concessionLock(p, kind, war(s, id), s.tick)) return s;
    const paid = chargeFee(s, id, 'politicalAction', 1);
    if (!paid) return s;
    const c = chamber(p);
    return put(paid, id, {
      ...p,
      bill: { ...p.bill, concessions: [...(p.bill.concessions ?? []), kind] },
      parliament: { ...c, concessions: { ...c.concessions, [kind]: s.tick + 120 } },
    });
  }
  if (
    action === 'decree' &&
    p.bill &&
    p.bill.category !== 'enabling' &&
    (s.resources?.nations[id]?.treasury ?? Infinity) >= billPrice(s, id, p.bill)
  )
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
    const result = negotiate(p, id, Number(action.slice(-1)), s.tick);
    if (result === p) return s;
    const paid = chargeFee(s, id, 'politicalAction', 1);
    return paid ? put(paid, id, result) : s;
  }
  return s;
}
export function resolveGovernmentEvent(
  state: ConstructionState,
  id: string,
  eventId: number,
  answer: 'yes' | 'no' | 'acknowledged',
) {
  const politics = state.politics?.[id];
  if (!politics) return state;
  const next = decideEvent(politics, eventId, answer);
  if (next === politics) return state;
  const event = eventState(politics).history.find((entry) => entry.id === eventId)!;
  if (isCrisisEvent(event.kind) && answer !== 'acknowledged')
    return applyCrisisChoice(state, id, next, event, answer);
  const paid = answer === 'yes' ? chargeFee(state, id, 'politicalAction', 1) : state;
  return paid ? put(paid, id, next) : state;
}
export function processPoliticsTick(s: ConstructionState, id: string) {
  const existing = s.politics?.[id];
  if (existing)
    for (const event of eventState(existing).history) {
      if (event.kind !== 'election' || event.status || event.expires > s.tick) continue;
      const approved = resolveGovernmentEvent(s, id, event.id, 'yes');
      s = approved === s ? resolveGovernmentEvent(s, id, event.id, 'no') : approved;
    }
  const p = s.politics?.[id] ?? initialPolitics(id);
  const stress =
    Math.max(0, (s.nations[id]?.unemployment ?? 0) - 15) + (s.economy?.[id]?.inflation ?? 0) * 0.15;
  const popularity = p.popularity ?? initialPopularity(id);
  const shift = Math.min(popularity[1], popularity[2], stress * 0.002);
  let next: PoliticsState = {
    ...p,
    power: Math.min(MAX_POLITICAL_POWER, p.power + 0.025),
    popularity: p.regional
      ? popularity
      : popularity.map((v, i) => v + ([0, 3].includes(i) ? shift : -shift)),
  };
  if (next.regional && shift > 0) {
    next = { ...next, popularity: popularity.map((v, i) => v + ([0, 3].includes(i) ? shift : -shift)) };
  }
  if (next.bill?.category === 'tax')
    next.bill = { ...next.bill, civicSupport: taxPreferences(s, id, next.bill.law) };
  next = expireEvents(updateRelations(next, s.tick), s.tick);
  if (!p.parliamentAbolished && s.tick >= chamber(p).nextElection)
    next = announce({ ...next, parliament: election(next, s.tick) }, 'election', s.tick);
  next = { ...next, aiProposal: nextPartyProposal(s, id, next, !p.bill) };
  if (next.ignoredAlerts?.some((a) => a.resolved && s.tick - a.tick >= EVENT_LIFETIME))
    next.ignoredAlerts = next.ignoredAlerts.filter(
      (a) => !a.resolved || s.tick - a.tick < EVENT_LIFETIME,
    );
  if (!p.bill) return put(s, id, next);
  if (p.bill.ticks <= 1) return finish(s, id, next, calculateBillSupport(next, war(s, id)) >= 51);
  return put(s, id, { ...next, bill: { ...next.bill!, ticks: p.bill.ticks - 1 } });
}

export const PARTY_COLORS = ['#b85e52', '#588bb7', '#aea05f', '#686573'];
