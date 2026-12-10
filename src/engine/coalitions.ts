import { EVENT_LIFETIME, isChoiceEvent } from '../types/political-events.ts';
import type { PoliticalEvent, PoliticalEvents } from '../types/political-events';
import type { PoliticsState, Bill } from '../types/politics';
import { chamber, scenarioRuling } from './parliament.ts';

export const relationPairs = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 3],
];
export const coalitionRuling = (p: PoliticsState, id: string) => p.rulingBloc ?? scenarioRuling[id] ?? 1;
const clamp = (n: number) => Math.max(-5, Math.min(5, n));
export function eventState(p: PoliticsState): PoliticalEvents {
  return (
    p.events ?? {
      nextId: 1,
      history: [],
      relations: [1, -2, -4, 0, -2, 1],
      lastProposal: [-999, -999, -999, -999],
    }
  );
}
export function relation(p: PoliticsState, a: number, b: number) {
  return (
    eventState(p).relations[
      relationPairs.findIndex(([x, y]) => x === Math.min(a, b) && y === Math.max(a, b))
    ] ?? 0
  );
}
export function billTraits(bill?: Bill): number[] {
  if (!bill) return [0, 0, 0, 0];
  switch (bill.law) {
    case 'DEPRESSION':
      return [-2, -1, 0, 1];
    case 'CIVILIAN':
      return [0, 2, 0, -2];
    case 'PARTIAL_MOB':
      return [0, -1, 2, 1];
    case 'WAR_ECONOMY':
      return [1, -2, 1, 2];
    case 'TOTAL_MOB':
      return [2, -3, 0, 3];
    case 'FREE_TRADE':
      return [-3, 2, 0, -2];
    case 'LIMITED_EXPORTS':
      return [0, 0, 2, 0];
    case 'CLOSED_ECONOMY':
      return [2, -3, 0, 3];
    case 'CONSCRIPTION':
      return [-1, -1, 2, 3];
    case 'WAR_JUSTIFICATION':
      return [-1, -2, 2, 3];
    case 'BAN_PARTY':
      return [0, -3, 1, 2].map((v, i) => (i === bill.party ? -5 : v));
    case 'LOW':
      return [-2, 2, 2, 0];
    case 'STANDARD':
      return [0, 0, 1, 0];
    case 'HIGH':
      return [2, -1, -3, 0];
    case 'ENABLING_ACT':
      return [-2, -5, -1, 4];
  }
}
export function coalitionLock(p: PoliticsState, id: string, party: number, tick: number) {
  if (p.parliamentAbolished) return '의회 해산';
  if (party === coalitionRuling(p, id)) return '집권당';
  if (chamber(p).banned.includes(party) || !chamber(p).partySeats[party]) return '협상할 원내 의석 없음';
  if (p.coalition.includes(party)) return '';
  if (!p.bill && chamber(p).nextElection - tick > 120) return '법안 심의 또는 총선 전 30일에 제안 가능';
  if (tick - eventState(p).lastProposal[party] < 28) return '같은 정당은 7일 뒤 재협상 가능';
  return '';
}
export function announce(
  p: PoliticsState,
  kind: PoliticalEvent['kind'],
  tick: number,
  party?: number,
  refusal?: PoliticalEvent['refusal'],
  crisis?: PoliticalEvent['crisis'],
  billName?: string,
): PoliticsState {
  const events = eventState(p);
  const record = {
    id: events.nextId,
    kind,
    party,
    refusal,
    crisis,
    ...(billName ? { billName } : {}),
    created: tick,
    expires: tick + (kind === 'ai_vote' ? 28 : EVENT_LIFETIME),
  };
  return {
    ...p,
    events: { ...events, nextId: events.nextId + 1, history: [...events.history.slice(-79), record] },
  };
}
export function negotiate(p: PoliticsState, id: string, party: number, tick: number) {
  if (coalitionLock(p, id, party, tick)) return p;
  const c = chamber(p),
    ruling = coalitionRuling(p, id);
  if (p.coalition.includes(party))
    return announce(
      {
        ...p,
        coalition: p.coalition.filter((i) => i !== party),
        parliament: { ...c, nextElection: Math.min(c.nextElection, tick + 28) },
      },
      'withdrawn',
      tick,
      party,
    );
  const events = eventState(p);
  const affinity = relation(p, ruling, party);
  const preference = billTraits(p.bill)[party];
  const accepted = affinity + preference >= 1;
  const legitimacyLoss = accepted ? 0 : Math.min(5, p.legitimacy);
  const pair = relationPairs.findIndex(
    ([a, b]) => a === Math.min(ruling, party) && b === Math.max(ruling, party),
  );
  return announce(
    {
      ...p,
      coalition: accepted ? [...p.coalition, party] : p.coalition,
      legitimacy: p.legitimacy - legitimacyLoss,
      events: {
        ...events,
        relations: events.relations.map((v, i) => (i === pair ? clamp(v + (accepted ? 1 : -1)) : v)),
        lastProposal: events.lastProposal.map((v, i) => (i === party ? tick : v)),
      },
    },
    accepted ? 'accepted' : 'rejected',
    tick,
    party,
    accepted ? undefined : { affinity, preference, legitimacyLoss },
  );
}
export function updateRelations(p: PoliticsState, tick: number) {
  if (tick % 28 !== 0) return p;
  const e = eventState(p),
    traits = billTraits(p.bill),
    popularity = p.popularity ?? [15, 35, 35, 15];
  return {
    ...p,
    events: {
      ...e,
      relations: relationPairs.map(([a, b], i) => {
        const difference = Math.abs(traits[a] - traits[b]);
        const change =
          difference >= 4
            ? -0.7
            : difference <= 1 && p.bill
              ? 0.35
              : Math.abs(popularity[a] - popularity[b]) > 25
                ? -0.25
                : 0.15;
        return Math.round(clamp(e.relations[i] + change) * 100) / 100;
      }),
    },
  };
}
export function decideEvent(p: PoliticsState, id: number, answer: 'yes' | 'no' | 'acknowledged') {
  const e = eventState(p),
    event = e.history.find((x) => x.id === id);
  if (!event || event.status || isChoiceEvent(event.kind) === (answer === 'acknowledged')) return p;
  return {
    ...p,
    legitimacy: Math.min(100, p.legitimacy + (event.kind === 'election' && answer === 'yes' ? 3 : 0)),
    power: Math.max(0, p.power - (event.kind === 'election' && answer === 'yes' ? 5 : 0)),
    events: {
      ...e,
      handledChoices:
        answer === 'acknowledged'
          ? e.handledChoices
          : [...new Set([...(e.handledChoices ?? []), event.kind])],
      history: e.history.map((x) => (x === event ? { ...x, status: answer } : x)),
    },
  };
}
export function expireEvents(p: PoliticsState, tick: number) {
  const next = eventState(p).history.reduce(
    (next, e) =>
      !e.status && e.expires <= tick
        ? decideEvent(
            next,
            e.id,
            e.kind === 'election' ? 'yes' : isChoiceEvent(e.kind) ? 'no' : 'acknowledged',
          )
        : next,
    p,
  );
  const events = eventState(next);
  const history = events.history.filter((e) => tick - e.created < EVENT_LIFETIME);
  return history.length === events.history.length ? next : { ...next, events: { ...events, history } };
}
