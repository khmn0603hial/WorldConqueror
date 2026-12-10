import { subjectRelations, subjectParent } from '../data/subjects.ts';
import type { ConstructionState } from '../types/construction';
import { initialPolitics } from './politics.ts';
import { eventState } from './coalitions.ts';
import { EVENT_LIFETIME } from '../types/political-events.ts';
import { nonAggression, sovietPolishPair } from './partition-pacts.ts';
import { guaranteesIndependence } from './guarantees.ts';
export function enterWar(s: ConstructionState, a: string, b: string): ConstructionState {
  if (guaranteesIndependence(s, a, b)) return s;
  let next = joinExistingWar(s, a, b);
  if (next === s) return s;
  if (
    sovietPolishPair(a, b) &&
    (s.germanFocus?.pact || s.army?.europe?.separatePolishWar || s.army?.europe?.historicalStart)
  ) {
    return next.army && next.army.europe
      ? { ...next, army: { ...next.army, europe: { ...next.army.europe, separatePolishWar: true } } }
      : next;
  }
  const offense = Object.values(s.army?.factions ?? {}).find((members) => members.includes(a)) ?? [a];
  for (const [guarantor, targets] of Object.entries(s.army?.guarantees ?? {})) {
    if (!targets.includes(b) || offense.includes(guarantor) || s.army?.defeated?.includes(guarantor))
      continue;
    for (const attacker of offense) next = joinExistingWar(next, guarantor, attacker);
    if (next.resources?.nations[guarantor]?.atWarWith.includes(a) && next.army)
      next = {
        ...next,
        army: {
          ...next.army,
          guarantees: { ...next.army.guarantees, [guarantor]: targets.filter((id) => id !== b) },
        },
      };
  }
  return next;
}
export function joinExistingWar(s: ConstructionState, a: string, b: string) {
  const r = s.resources,
    left = r?.nations[a],
    right = r?.nations[b];
  if (
    a === b ||
    !r ||
    !left ||
    !right ||
    left.atWarWith.includes(b) ||
    nonAggression(s, a, b) ||
    (s.army?.europe?.partitioned && sovietPolishPair(a, b))
  )
    return s;
  return {
    ...s,
    resources: {
      ...r,
      nations: {
        ...r.nations,
        [a]: { ...left, atWarWith: [...left.atWarWith, b] },
        [b]: { ...right, atWarWith: [...new Set([...right.atWarWith, a])] },
      },
    },
  };
}
export function joinWars(state: ConstructionState, player: string | null = null) {
  let s = state;
  const requests = new Set<string>();
  for (const [child, parent] of Object.entries(subjectRelations(state.army))) {
    const r = s.resources,
      a = r?.nations[child],
      b = r?.nations[parent];
    if (!r || !a || !b || s.army?.defeated?.some((id) => id === child || id === parent)) continue;
    if (!a.transitAllies.includes(parent) || !b.transitAllies.includes(child)) {
      s = {
        ...s,
        resources: {
          ...r,
          nations: {
            ...r.nations,
            [child]: { ...a, transitAllies: [...new Set([...a.transitAllies, parent])] },
            [parent]: { ...b, transitAllies: [...new Set([...b.transitAllies, child])] },
          },
        },
      };
    }
    for (const opponent of b.atWarWith) if (opponent !== child) s = joinExistingWar(s, child, opponent);
    for (const opponent of a.atWarWith) {
      if (opponent === parent || s.resources!.nations[parent].atWarWith.includes(opponent)) continue;
      if (parent !== player) {
        s = joinExistingWar(s, parent, opponent);
        continue;
      }
      const key = [parent, child, opponent].join(':');
      requests.add(key);
      if (s.army?.subjectCalls?.includes(key)) continue;
      const p = s.politics?.[parent] ?? initialPolitics(parent),
        ev = eventState(p);
      const entry = {
        kind: 'subject_call' as const,
        id: ev.nextId,
        created: s.tick,
        expires: s.tick + EVENT_LIFETIME,
        warCall: { child, opponent },
      };
      s = {
        ...s,
        politics: {
          ...s.politics,
          [parent]: {
            ...p,
            events: { ...ev, nextId: ev.nextId + 1, history: [...ev.history.slice(-79), entry] },
          },
        },
        army: s.army && { ...s.army, subjectCalls: [...(s.army.subjectCalls ?? []), key] },
      };
    }
  }
  const seen = s.army?.subjectCalls;
  if (seen?.some((key) => !requests.has(key)))
    s = { ...s, army: { ...s.army!, subjectCalls: seen.filter((k) => requests.has(k)) } };
  return s;
}
export function answerSubjectCall(
  s: ConstructionState,
  parent: string,
  call: { child: string; opponent: string } | undefined,
  accept: boolean,
) {
  return accept &&
    call &&
    subjectParent(call.child, s.army) === parent &&
    s.resources?.nations[call.child]?.atWarWith.includes(call.opponent)
    ? joinWars(joinExistingWar(s, parent, call.opponent), parent)
    : s;
}
