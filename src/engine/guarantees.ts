import type { ConstructionState } from '../types/construction';

export function guaranteesIndependence(s: ConstructionState, from: string, to: string) {
  return s.army?.guarantees?.[from]?.includes(to) ?? false;
}

export function setIndependenceGuarantee(
  s: ConstructionState,
  from: string,
  to: string,
  enabled: boolean,
) {
  const army = s.army;
  const nations = s.resources?.nations;
  if (
    !army ||
    from === to ||
    !nations?.[from] ||
    !nations[to] ||
    army.defeated?.some((id) => id === from || id === to) ||
    (enabled && nations[from].atWarWith.includes(to))
  )
    return s;
  if (enabled === guaranteesIndependence(s, from, to)) return s;
  const targets = army.guarantees?.[from] ?? [];
  return {
    ...s,
    army: {
      ...army,
      guarantees: {
        ...army.guarantees,
        [from]: enabled ? [...targets, to] : targets.filter((id) => id !== to),
      },
    },
  };
}
