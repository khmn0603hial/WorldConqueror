import type { ConstructionContext, ConstructionState } from '../types/construction';
import { subjectTrade } from '../data/subjects.ts';
import { sameFaction } from './factions.ts';

export function liberatedController(
  s: ConstructionState,
  c: ConstructionContext,
  id: string,
  captor: string,
) {
  const profile = c.profiles.get(id);
  const grantedCore = s.army?.focusCores?.[id];
  const cores = new Set([...(profile?.coreCountryIds ?? []), grantedCore]);
  if (profile?.homeland && profile.ownerId) cores.add(profile.ownerId);
  const formerOwner = s.army?.annexed?.[id] ?? profile?.ownerId;
  return (
    [formerOwner, grantedCore, ...cores].find(
      (nation) =>
        !!nation &&
        cores.has(nation) &&
        !s.army?.defeated?.includes(nation) &&
        !s.resources?.nations[captor]?.atWarWith.includes(nation) &&
        (nation === captor || sameFaction(s, captor, nation) || subjectTrade(captor, nation, s.army)),
    ) ?? captor
  );
}
