import type { ConstructionState, ConstructionContext } from '../types/construction';
import { joinWars } from './subject-wars.ts';
export function eliminated(s: ConstructionState, c: ConstructionContext, id: string) {
  if (!s.army?.annexed || !s.army.defeated?.includes(id)) return false;
  const owns = (p: { id: string; ownerId: string }) => (s.army!.annexed?.[p.id] ?? p.ownerId) === id;
  return ![...c.profiles.values()].some(owns);
}
export function declareWar(s: ConstructionState, c: ConstructionContext, from: string, to: string) {
  const r = s.resources,
    a = r?.nations[from],
    b = r?.nations[to];
  if (
    !r ||
    !a ||
    !b ||
    from === to ||
    a.atWarWith.includes(to) ||
    a.transitAllies.includes(to) ||
    b.transitAllies.includes(from) ||
    eliminated(s, c, from) ||
    eliminated(s, c, to) ||
    s.army?.peace?.some(
      (p) => [from, to].includes(p.loser) || p.subjects?.some((id) => id === from || id === to),
    )
  )
    return s;
  return joinWars(
    {
      ...s,
      resources: {
        ...r,
        nations: {
          ...r.nations,
          [from]: { ...a, atWarWith: [...a.atWarWith, to] },
          [to]: { ...b, atWarWith: [...b.atWarWith, from] },
        },
      },
    },
    from,
  );
}
export function divisionVisible(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  location: string,
) {
  const controls = (id: string) => s.army?.control[id] ?? c.profiles.get(id)?.ownerId;
  return (
    controls(location) === n || !!c.profiles.get(location)?.neighborIds.some((id) => controls(id) === n)
  );
}
