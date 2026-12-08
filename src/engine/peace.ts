import { overlords } from '../data/subjects.ts';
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
    const parent = overlords[loser];
    if (parent && next.resources!.nations[parent] && !next.army?.defeated?.includes(parent)) continue;
    const { cities, lost } = cityLoss(next, c, loser);
    if (!cities.length || lost.length !== cities.length) continue;
    const winner = next.army!.control[lost[0].id];
    if (!winner) continue;
    const army = structuredClone(next.army!),
      nations = { ...next.resources!.nations };
    const subjects = Object.entries(overlords)
      .filter(
        ([child, parent]) =>
          parent === loser && nations[child]?.atWarWith.some((id) => r.atWarWith.includes(id)),
      )
      .map(([child]) => child);
    const defeated = [loser, ...subjects];
    for (const [id, nation] of Object.entries(nations)) {
      if (defeated.includes(id)) {
        nations[id] = { ...nation, atWarWith: [] };
      } else if (nation.atWarWith.some((enemy) => defeated.includes(enemy))) {
        nations[id] = {
          ...nation,
          atWarWith: nation.atWarWith.filter((enemy) => !defeated.includes(enemy)),
        };
      }
    }
    for (const u of army.corps) {
      if (
        defeated.includes(u.nation) ||
        [u.target, ...(u.march?.path ?? [])].some(
          (id) => id && defeated.includes(controller(army, c, id) ?? ''),
        )
      ) {
        delete u.target;
        delete u.march;
      }
    }
    army.corps = army.corps.filter((u) => !defeated.includes(u.nation));
    next = { ...next, army, resources: { ...next.resources!, nations } };
    (army.defeated ??= []).push(...defeated);
    (army.peace ??= []).push({ winner, loser, subjects });
    if (player !== winner && !defeated.includes(player ?? ''))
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
  const members = [loser, ...(agreement.subjects ?? [])];
  const army = structuredClone(s.army!);
  army.annexed ??= {};
  for (const p of c.profiles.values())
    if (members.includes(p.ownerId) && !army.annexed[p.id]) delete army.control[p.id];
  for (const region of c.politicalStates ?? [])
    if (members.includes(region.ownerId) && demands.includes(region.id))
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
  const members = [loser, ...(s.army?.peace?.find((p) => p.loser === loser)?.subjects ?? [])];
  return (c.politicalStates ?? [])
    .filter(
      (r) => members.includes(r.ownerId) && r.provinceIds.some((id) => s.army?.control[id] === winner),
    )
    .map((r) => r.id);
}
export function peaceInvolves(s: ConstructionState, nation: string) {
  return !!s.army?.peace?.some(
    (p) => p.winner === nation || p.loser === nation || p.subjects?.includes(nation),
  );
}
