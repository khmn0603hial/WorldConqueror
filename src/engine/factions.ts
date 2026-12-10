import { initialPolitics } from './politics.ts';
import { announce } from './coalitions.ts';
import type { ConstructionState } from '../types/construction';
import { scenarioRuling } from './parliament.ts';
import { joinExistingWar, joinWars } from './subject-wars.ts';

export const factionLeader = (s: ConstructionState, id: string) =>
  Object.entries(s.army?.factions ?? {}).find(([, members]) => members.includes(id))?.[0];
export function sameFaction(s: ConstructionState, a: string, b: string) {
  const leader = factionLeader(s, a);
  return !!leader && s.army?.factions?.[leader].includes(b) === true;
}

export function manageFaction(
  s: ConstructionState,
  n: string,
  action: string,
  target?: string,
  scripted = false,
) {
  if (!s.army || !s.resources?.nations[n]) return s;
  const factions = { ...s.army.factions };
  const leader = factionLeader(s, n);
  let next = s;
  if (action === 'create' && !leader) factions[n] = [n];
  else if (action === 'dissolve' && leader === n) delete factions[n];
  else if (action === 'leave' && leader && leader !== n)
    factions[leader] = factions[leader].filter((id) => id !== n);
  else if (action === 'invite' && target && leader === n && !factionLeader(s, target)) {
    const other = s.resources.nations[target];
    if (!other || factions[n].some((member) => other.atWarWith.includes(member))) return s;
    const ruling = (id: string) => s.politics?.[id]?.rulingBloc ?? scenarioRuling[id] ?? 1;
    const enemies = new Set(factions[n].flatMap((id) => s.resources!.nations[id].atWarWith));
    if (!scripted && ruling(n) !== ruling(target) && !other.atWarWith.some((id) => enemies.has(id)))
      return s;
    factions[n] = [...factions[n], target];
    for (const id of other.atWarWith) enemies.add(id);
    for (const member of factions[n])
      for (const enemy of enemies) next = joinExistingWar(next, member, enemy);
  } else return s;
  return notifyWarEntries(s, joinWars({ ...next, army: { ...next.army!, factions } }, n));
}

const factionNames: Record<string, string> = { GBR: '연합국', SOV: '코민테른' };
export const factionName = (id: string, fallback: string, axis: boolean) =>
  id === 'GER' && axis ? '추축국' : (factionNames[id] ?? fallback);

export function notifyWarEntries(
  before: ConstructionState,
  after: ConstructionState,
  direct: string[] = [],
) {
  if (before.resources === after.resources) return after;
  let politics = after.politics;
  for (const [id, n] of Object.entries(after.resources?.nations ?? {})) {
    if (direct.includes(id)) continue;
    for (const enemy of n.atWarWith) {
      if (before.resources?.nations[id]?.atWarWith.includes(enemy)) continue;
      politics = {
        ...politics,
        [id]: announce(
          politics?.[id] ?? initialPolitics(id),
          'faction_entry',
          after.tick,
          undefined,
          undefined,
          undefined,
          enemy,
        ),
      };
    }
  }
  return { ...after, politics };
}
