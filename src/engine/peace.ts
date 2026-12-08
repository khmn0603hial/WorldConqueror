import type { ConstructionState, ConstructionContext } from '../types/construction';
import { controller } from './army.ts';
export function cityLoss(s: ConstructionState, c: ConstructionContext, n: string) {
  const cities = [...c.profiles.values()].filter(
    (p) => p.ownerId === n && p.homeland && p.victoryPoints,
  );
  const lost = cities.filter((p) =>
    s.resources?.nations[n]?.atWarWith.includes(s.army?.control[p.id] ?? ''),
  );
  return { cities, lost, percent: cities.length ? Math.floor((100 * lost.length) / cities.length) : 0 };
}
export function peaceTick(s: ConstructionState, c: ConstructionContext, player: string | null) {
  if (!s.resources || !s.army || !Object.keys(s.army.control).length) return s;
  let next = s;
  for (const [loser, r] of Object.entries(s.resources.nations)) {
    if (!r.atWarWith.length || s.army.peace?.some((p) => p.loser === loser)) continue;
    if (next.army?.defeated?.includes(loser)) continue;
    const { cities, lost } = cityLoss(next, c, loser);
    if (!cities.length || lost.length !== cities.length) continue;
    const winner = next.army!.control[lost[0].id];
    if (!winner) continue;
    const army = structuredClone(next.army!),
      nations = { ...next.resources!.nations };
    const enemies = r.atWarWith;
    for (const id of [loser, ...enemies])
      if (nations[id])
        nations[id] = {
          ...nations[id],
          atWarWith: nations[id].atWarWith.filter((other) =>
            id === loser ? !enemies.includes(other) : other !== loser,
          ),
        };
    for (const u of army.corps) {
      if (
        u.nation === loser ||
        [u.target, ...(u.march?.path ?? [])].some((id) => id && controller(army, c, id) === loser)
      ) {
        delete u.target;
        delete u.march;
      }
    }
    army.corps = army.corps.filter((u) => u.nation !== loser);
    next = { ...next, army, resources: { ...next.resources!, nations } };
    (army.defeated ??= []).push(loser);
    (army.peace ??= []).push({ winner, loser });
    if (player !== winner && player !== loser)
      next = finishPeace(next, c, loser, occupiedDemands(next, c, loser, winner));
  }
  return next;
}
export function finishPeace(
  s: ConstructionState,
  c: ConstructionContext,
  loser: string,
  demands: string[],
) {
  const agreement = s.army?.peace?.find((p) => p.loser === loser);
  if (!agreement) return s;
  const army = structuredClone(s.army!);
  army.annexed ??= {};
  for (const p of c.profiles.values())
    if (p.ownerId === loser && !army.annexed[p.id]) delete army.control[p.id];
  for (const region of c.politicalStates ?? [])
    if (region.ownerId === loser && demands.includes(region.id))
      for (const id of region.provinceIds) {
        army.control[id] = agreement.winner;
        army.annexed[id] = agreement.winner;
      }
  army.peace = army.peace!.filter((p) => p.loser !== loser);
  return { ...s, army };
}

export function occupiedDemands(
  s: ConstructionState,
  c: ConstructionContext,
  loser: string,
  winner: string,
) {
  return (c.politicalStates ?? [])
    .filter((r) => r.ownerId === loser && r.provinceIds.some((id) => s.army?.control[id] === winner))
    .map((r) => r.id);
}
