import type { ConstructionContext, ConstructionState } from '../types/construction';
import { subjectTrade } from '../data/subjects.ts';
import { sameFaction } from './factions.ts';

export const alliedDeploymentShare = (nation: string) => (nation === 'USA' ? 0.8 : 0.2);

export function deploymentZone(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  id: string,
) {
  const profile = c.profiles.get(id);
  const owner = s.army?.annexed?.[id] ?? profile?.ownerId;
  if (
    owner === nation &&
    (profile?.homeland ||
      profile?.coreCountryIds?.includes(nation) ||
      s.army?.focusCores?.[id] === nation)
  )
    return 'home';
  if (
    owner &&
    owner !== nation &&
    (sameFaction(s, nation, owner) || subjectTrade(nation, owner, s.army))
  )
    return 'allied';
  return 'other';
}
export type DeploymentZone = ReturnType<typeof deploymentZone>;
