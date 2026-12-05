import {
  initialPolitics,
  initialPopularity,
  resolveGovernmentEvent,
  updatePolitics,
  finishBill,
  proposeBill,
  calculateBillSupport,
  isAtWar,
} from './politics.ts';
import { nextPartyProposal } from './party-proposals.ts';
import { announce, eventState, expireEvents, updateRelations } from './coalitions.ts';
import { chamber, election, MAX_POLITICAL_POWER } from './parliament.ts';
import { taxPreferences } from './tax-policy.ts';
import { assignedPeople } from './characters.ts';
import { EVENT_LIFETIME } from '../types/political-events.ts';
import type { ConstructionState } from '../types/construction';
import type { PoliticsState } from '../types/politics';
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
  const cabinet = assignedPeople(s, id).some((person) => person.role === 'cabinet');
  let next: PoliticsState = {
    ...p,
    power: Math.min(MAX_POLITICAL_POWER, p.power + 0.025 + (cabinet ? 0.02 : 0)),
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
  next = { ...next, aiProposal: nextPartyProposal(s, id, next) };
  if (next.ignoredAlerts?.some((a) => a.resolved && s.tick - a.tick >= EVENT_LIFETIME))
    next.ignoredAlerts = next.ignoredAlerts.filter(
      (a) => !a.resolved || s.tick - a.tick < EVENT_LIFETIME,
    );
  if (!p.bill) {
    const updated = updatePolitics(s, id, next);
    const proposal = next.aiProposal;
    return proposal
      ? proposeBill(updated, id, { category: 'trade', law: proposal.law }, proposal.sponsor)
      : updated;
  }
  if (p.bill.ticks <= 1)
    return finishBill(s, id, next, calculateBillSupport(next, isAtWar(s, id)) >= 51);
  return updatePolitics(s, id, { ...next, bill: { ...next.bill!, ticks: p.bill.ticks - 1 } });
}
