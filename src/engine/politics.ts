import { establishExile, frenchSettlement } from './europe-governments.ts';
import { answerSubjectCall } from './subject-wars.ts';
import { settleWeeklyEvent } from './weekly-effects.ts';
import { isWeeklyEvent } from '../types/weekly-events.ts';
import { billPrice, chargeFee, feeCost } from './treasury.ts';
import { sellFactory } from './factory-sale.ts';
import { TAX_POLICIES, taxPreferences } from './tax-policy.ts';
import { applyCrisisChoice } from './economic-crises.ts';
import { isCrisisEvent } from '../types/political-events.ts';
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
  chamber,
  coalitionForBill,
  LOBBY_COST,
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
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { economyLock, economyLaws } from './economy.ts';
import { applyEconomicBill } from './economic-bills.ts';
import { TRADE_LAWS } from '../data/resources.ts';
export { parties, PARTY_COLORS } from '../data/party-identity.ts';
export const seats = [15, 35, 35, 15];
export function initialPopularity(id: string): number[] {
  if (id === 'SOV') return [70, 10, 10, 10];
  if (id === 'USA') return [0, 42, 58, 0];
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
export const updatePolitics = (
  s: ConstructionState,
  id: string,
  p: PoliticsState,
): ConstructionState => ({
  ...s,
  politics: { ...s.politics, [id]: p },
});
export const isAtWar = (s: ConstructionState, id: string) =>
  !!s.resources?.nations[id]?.atWarWith.length;
export function proposeBill(s: ConstructionState, id: string, target: BillProposal, sponsor?: number) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (p.bill) return s;
  const treasury = s.resources?.nations[id]?.treasury;
  if (sponsor === undefined && treasury !== undefined && treasury + 1e-9 < billPrice(s, id, target))
    return s;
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
  if (
    target.category === 'foreign' &&
    (target.targetNation === id ||
      !s.resources?.nations[target.targetNation] ||
      p.warJustifications?.includes(target.targetNation))
  )
    return s;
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
    weekly: {
      ...p.weekly,
      coalitionConflict:
        coalition.length < p.coalition.length
          ? [
              ...new Set([
                ...(p.weekly?.coalitionConflict ?? []),
                ...p.coalition.filter((party) => !coalition.includes(party)),
              ]),
            ]
          : p.weekly?.coalitionConflict,
    },
    parliament:
      coalition.length < p.coalition.length
        ? { ...c, nextElection: Math.min(c.nextElection, s.tick + 28) }
        : c,
    result: undefined,
    aiProposal: sponsor === undefined ? p.aiProposal : undefined,
    bill: {
      ...target,
      ticks: 28,
      lobby: 0,
      sponsor,
      civicSupport: target.category === 'tax' ? taxPreferences(s, id, target.law) : undefined,
    },
  };
  if (p.parliamentAbolished) return finishBill(s, id, proposed, true);
  if (sponsor === undefined) return updatePolitics(s, id, proposed);
  const voteEvent = eventState(p).nextId;
  const notified = announce(
    proposed,
    'ai_vote',
    s.tick,
    sponsor,
    undefined,
    undefined,
    target.category === 'trade' ? TRADE_LAWS[target.law].name : target.law,
  );
  return updatePolitics(s, id, { ...notified, bill: { ...proposed.bill, voteEvent } });
}
export function finishBill(s: ConstructionState, id: string, p: PoliticsState, approved: boolean) {
  const bill = p.bill!;
  if (bill.voteEvent !== undefined) p = decideEvent(p, bill.voteEvent, 'no');
  const paid = approved
    ? chargeFee(s, id, 'legislation', billPrice(s, id, bill) / feeCost(s, id, 'legislation'))
    : s;
  if (!paid)
    return updatePolitics(
      s,
      id,
      announce({ ...p, bill: undefined, result: '법안 폐기 · 통과 비용 부족' }, 'factory_sale', s.tick),
    );
  const next = approved ? applyEconomicBill(paid, id, bill) : paid;
  let applied = next !== paid;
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
  if (approved && bill.category === 'foreign') {
    p = { ...p, warJustifications: [...new Set([...(p.warJustifications ?? []), bill.targetNation])] };
    applied = true;
  }
  return updatePolitics(applied ? next : s, id, {
    ...p,
    bill: undefined,
    result: applied ? '법안 통과' : '법안 부결',
  });
}
export function parliamentAction(s: ConstructionState, id: string, action: string) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (p.parliamentAbolished) return s;
  if (
    action === 'lobby' &&
    p.bill &&
    p.power >= LOBBY_COST &&
    p.bill.lobby < chamber(p).independentSeats
  ) {
    const paid = chargeFee(s, id, 'lobby', 1);
    if (!paid) return s;
    return updatePolitics(paid, id, {
      ...p,
      power: p.power - LOBBY_COST,
      bill: { ...p.bill, lobby: Math.min(chamber(p).independentSeats, p.bill.lobby + 3) },
    });
  }
  if (action.startsWith('concession:') && p.bill) {
    const kind = action.slice(11) as ConcessionType;
    if (!Object.hasOwn(CONCESSIONS, kind) || concessionLock(p, kind, isAtWar(s, id), s.tick)) return s;
    const paid = chargeFee(s, id, 'politicalAction', 1);
    if (!paid) return s;
    const c = chamber(p);
    return updatePolitics(paid, id, {
      ...p,
      bill: { ...p.bill, concessions: [...(p.bill.concessions ?? []), kind] },
      parliament: { ...c, concessions: { ...c.concessions, [kind]: s.tick + 120 } },
    });
  }
  if (
    action === 'decree' &&
    (p.weekly?.decreeLockUntil ?? 0) <= s.tick &&
    p.bill &&
    p.bill.category !== 'enabling' &&
    (s.resources?.nations[id]?.treasury ?? Infinity) >= billPrice(s, id, p.bill)
  )
    return finishBill(
      s,
      id,
      {
        ...p,
        legitimacy: Math.max(0, p.legitimacy - 15),
        weekly: { ...p.weekly, decrees: (p.weekly?.decrees ?? 0) + 1 },
        militancy: p.militancy.map((m, i) =>
          Math.min(100, m + (partyVotes(p, p.bill!, isAtWar(s, id))[i] ? 0 : 12)),
        ),
      },
      true,
    );
  if (/^coalition[0-3]$/.test(action)) {
    const result = negotiate(p, id, Number(action.slice(-1)), s.tick);
    if (result === p) return s;
    const paid = chargeFee(s, id, 'politicalAction', 1);
    return paid ? updatePolitics(paid, id, result) : s;
  }
  return s;
}
export function resolveGovernmentEvent(
  state: ConstructionState,
  id: string,
  eventId: number,
  answer: 'yes' | 'no' | 'acknowledged',
  context?: ConstructionContext,
) {
  const politics = state.politics?.[id];
  if (!politics) return state;
  const next = decideEvent(politics, eventId, answer);
  if (next === politics) return state;
  const event = eventState(politics).history.find((entry) => entry.id === eventId)!;
  if (event.kind === 'subject_call')
    return answerSubjectCall(updatePolitics(state, id, next), id, event.warCall, answer === 'yes');
  if (event.kind === 'french_settlement')
    return context
      ? frenchSettlement(updatePolitics(state, id, next), context, answer === 'yes')
      : state;
  if (event.kind === 'exile_request') {
    if (!context) return state;
    const decided = updatePolitics(state, id, next);
    return answer === 'yes' && (event.billName === 'POL' || event.billName === 'FRA')
      ? establishExile(decided, context, event.billName)
      : decided;
  }
  if (event.kind === 'poland_partitioned') return updatePolitics(state, id, next);
  if (event.kind === 'factory_sale') {
    if (answer === 'no') return updatePolitics(state, id, next);
    const sold = context ? sellFactory(state, context, id, event.id) : state;
    return sold === state ? state : updatePolitics(sold, id, next);
  }
  if (event.kind === 'ai_vote') {
    return politics.bill?.voteEvent === eventId && answer !== 'acknowledged'
      ? updatePolitics(state, id, { ...next, bill: { ...politics.bill, rulingVote: answer === 'yes' } })
      : updatePolitics(state, id, next);
  }
  if (isWeeklyEvent(event.kind) && answer !== 'acknowledged')
    return settleWeeklyEvent(state, id, next, event, answer === 'yes');
  if (isCrisisEvent(event.kind) && answer !== 'acknowledged')
    return applyCrisisChoice(state, id, next, event, answer);
  const paid = answer === 'yes' ? chargeFee(state, id, 'politicalAction', 1) : state;
  return paid ? updatePolitics(paid, id, next) : state;
}
export { processPoliticsTick } from './politics-tick.ts';

export { partyNames, partyColors } from '../data/party-identity.ts';
