import type { Army } from '../types/army';
import type { ConstructionContext } from '../types/construction';

export function removeAnnexedForces(
  army: Army,
  context: ConstructionContext,
  nations: readonly string[],
): Army {
  if (!nations.length || !army.annexed) return army;
  const gone = new Set(nations);
  const annexed = army.annexed;
  for (const p of context.profiles.values()) {
    gone.delete(annexed[p.id] ?? p.ownerId);
    if (!gone.size) return army;
  }
  return {
    ...army,
    corps: army.corps.filter((unit) => !gone.has(unit.nation)),
    groups: army.groups?.filter((group) => !gone.has(group.nation)),
    training: army.training?.filter((job) => !gone.has(job.nation)),
    defeated: [...new Set([...(army.defeated ?? []), ...gone])],
  };
}
