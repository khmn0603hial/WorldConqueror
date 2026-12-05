import { EVENT_LIFETIME } from '../types/political-events.ts';
import type { ConstructionState } from '../types/construction';
import type { PoliticsState } from '../types/politics';
import type { TradeLaw } from '../types/resources';
import { chamber, scenarioRuling } from './parliament.ts';

const partyLaw: TradeLaw[] = ['CLOSED_ECONOMY', 'FREE_TRADE', 'LIMITED_EXPORTS', 'CLOSED_ECONOMY'];

export function nextPartyProposal(
  state: ConstructionState,
  id: string,
  politics: PoliticsState,
  canPropose: boolean,
) {
  if (politics.parliamentAbolished) return undefined;
  if (
    politics.aiProposal &&
    state.tick - politics.aiProposal.created < EVENT_LIFETIME &&
    politics.aiProposal.law !== state.resources?.nations[id]?.law
  )
    return politics.aiProposal;
  if (!canPropose || !state.tick || state.tick % 360 !== 0) return;
  const current = state.resources?.nations[id]?.law;
  if (!current) return;
  const ruling = politics.rulingBloc ?? scenarioRuling[id] ?? 1;
  const c = chamber(politics);
  const sponsor = c.partySeats
    .map((seats, party) => ({ party, seats }))
    .filter(
      ({ party, seats }) =>
        party !== ruling && seats > 0 && !c.banned.includes(party) && partyLaw[party] !== current,
    )
    .sort((a, b) => b.seats - a.seats)[0]?.party;
  if (sponsor !== undefined) return { law: partyLaw[sponsor], sponsor, created: state.tick };
}
