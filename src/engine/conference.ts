import { peaceProvinceIds } from './peace-regions.ts';
import type { Conference } from '../types/army';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { subjectParent } from '../data/subjects.ts';
import { factionLeader } from './factions.ts';

export function createConference(
  s: ConstructionState,
  c: ConstructionContext,
  winners: string[],
  losers: string[],
): Conference {
  const points: Record<string, number> = {};
  for (const id of winners) points[id] = 1 + Math.floor((s.army?.casualties?.[id] ?? 0) / 1000);
  for (const [id, n] of Object.entries(s.army?.control ?? {}))
    if (n in points && losers.includes(s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId ?? ''))
      points[n] += 2;
  const limitedSovietDelegation =
    losers.includes('GBR') &&
    s.army?.europe?.separatePolishWar &&
    !s.resources?.nations.SOV?.atWarWith.includes('GBR');
  if (winners.includes('SOV') && limitedSovietDelegation) {
    const e = s.army!.europe!;
    const held = Object.entries(s.army!.control).filter(
      ([id, owner]) => owner === 'SOV' && c.profiles.get(id)?.ownerId === 'POL',
    ).length;
    points.SOV = e.sovietCreditVoided
      ? 0
      : Math.min(
          15,
          Math.ceil((e.sovietPolishLosses ?? 0) / 1000) + Math.ceil((e.sovietPolishSites ?? held) / 2),
        );
  }
  const ranked = [...winners].sort(
    (a, b) =>
      Number(factionLeader(s, b) === b) - Number(factionLeader(s, a) === a) ||
      points[b] - points[a] ||
      a.localeCompare(b),
  );
  const order: string[] = [];
  while (ranked.length) {
    const i = ranked.findIndex((id) => !ranked.includes(subjectParent(id, s.army)));
    order.push(...ranked.splice(i < 0 ? 0 : i, 1));
  }
  return { order, turn: 0, points, claims: {}, satisfied: [] };
}
export const currentDelegate = (v: Conference) => v.dispute?.next ?? v.order[v.turn % v.order.length];
function advance(v: Conference) {
  for (const n of v.order) if (v.points[n] < 1 && !v.satisfied.includes(n)) v.satisfied.push(n);
  if (v.satisfied.length === v.order.length) return;
  do {
    v.turn++;
  } while (v.satisfied.includes(currentDelegate(v)));
}
export function negotiate(v: Conference, n: string, action: string, region = ''): Conference {
  if (action === 'cancel' && v.claims[region] === n && v.dispute?.region !== region) {
    const next = structuredClone(v);
    next.points[n] += next.claimCosts?.[region] ?? 1;
    delete next.claims[region];
    delete next.puppetClaims?.[region];
    delete next.claimCosts?.[region];
    next.satisfied = next.satisfied.filter((id) => id !== n);
    if (!next.dispute && next.satisfied.includes(currentDelegate(next))) advance(next);
    return next;
  }
  if (currentDelegate(v) !== n || v.satisfied.includes(n)) return v;
  const next = structuredClone(v),
    d = next.dispute;
  if (d) {
    if (action === 'bid' && next.points[n] > d.bid) {
      d.high = n;
      d.bid++;
      d.next = d.bidders.find((id) => id !== n)!;
      return next;
    }
    if (action !== 'yield') return v;
    const owner = next.claims[d.region];
    if (owner === d.high) {
      // The defender keeps the demand and pays the winning bid.
      setDemand(next, d.region, owner, d.bid, !!d.puppetBidders?.[owner]);
    } else setDemand(next, d.region, d.high, d.bid, !!d.puppetBidders?.[d.high]);
    delete next.dispute;
  } else if (action === 'puppet' && next.points[n] >= 1) {
    next.points[n]--;
  } else if (action === 'satisfied') {
    next.satisfied.push(n);
  } else if (action === 'pass') {
    /* No demand on this turn. */
  } else if ((action === 'claim' || action === 'puppet-claim') && region && next.points[n] >= 1) {
    const owner = next.claims[region];
    if (owner === n) return v;
    const puppet = action === 'puppet-claim';
    if (owner && !next.satisfied.includes(owner)) {
      next.dispute = { region, bidders: [owner, n], next: owner, high: n, bid: 1 };
      if (puppet || next.puppetClaims?.[region]) {
        next.dispute.puppetBidders = {};
        if (puppet) next.dispute.puppetBidders[n] = true;
        if (next.puppetClaims?.[region]) next.dispute.puppetBidders[owner] = true;
      }
      return next;
    }
    // A delegate who has finished cannot counterbid. Its provisional claims remain contestable.
    setDemand(next, region, n, 1, puppet);
  } else return v;
  advance(next);
  return next;
}
function setDemand(v: Conference, region: string, nation: string, cost: number, puppet: boolean) {
  const previous = v.claims[region] === nation ? (v.claimCosts?.[region] ?? 1) : 0;
  v.claims[region] = nation;
  v.points[nation] -= cost;
  (v.claimCosts ??= {})[region] = previous + cost;
  if (puppet) (v.puppetClaims ??= {})[region] = true;
  else delete v.puppetClaims?.[region];
}
export function automateConference(
  v: Conference,
  s: ConstructionState,
  c: ConstructionContext,
  losers: string[],
  player: string | null,
  protectedRegion?: string,
) {
  const regions = (c.politicalStates ?? []).filter(
    (r) => r.id !== protectedRegion && peaceProvinceIds(s, r, losers).length,
  );
  while (v.satisfied.length < v.order.length && currentDelegate(v) !== player) {
    const n = currentDelegate(v),
      d = v.dispute;
    if (d) {
      const region = regions.find((r) => r.id === d.region);
      const hasCore = region?.coreCountryIds.includes(n);
      const otherHasCore = region?.coreCountryIds.includes(d.high);
      const resist =
        hasCore || (!otherHasCore && factionLeader(s, d.high) !== d.high && factionLeader(s, n) === n);
      v = negotiate(v, n, resist && v.points[n] > d.bid ? 'bid' : 'yield');
    } else {
      const target =
        regions.find((r) => !v.claims[r.id] && r.coreCountryIds.includes(n)) ??
        regions.find((r) => !v.claims[r.id] && r.provinceIds.some((id) => s.army?.control[id] === n)) ??
        regions.find((r) => !v.claims[r.id]);
      v = negotiate(v, n, target && v.points[n] ? 'claim' : 'satisfied', target?.id);
    }
  }
  return v;
}
