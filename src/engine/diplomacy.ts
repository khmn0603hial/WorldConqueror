import type { ConstructionState, ConstructionContext } from '../types/construction';
import { joinWars } from './subject-wars.ts';
export function eliminated(s: ConstructionState, c: ConstructionContext, id: string) {
  if (!s.army?.annexed || !s.army.defeated?.includes(id)) return false;
  const owns = (p: { id: string; ownerId: string }) => (s.army!.annexed?.[p.id] ?? p.ownerId) === id;
  return ![...c.profiles.values()].some(owns);
}
export function warDeclarationBlock(
  s: ConstructionState,
  c: ConstructionContext,
  from: string,
  to: string,
) {
  const r = s.resources,
    a = r?.nations[from],
    b = r?.nations[to];
  if (!a || !b || from === to || eliminated(s, c, from) || eliminated(s, c, to))
    return '선전포고할 수 없는 국가입니다.';
  if (a.atWarWith.includes(to)) return '이미 교전 중입니다.';
  if (a.transitAllies.includes(to) || b.transitAllies.includes(from)) return '동맹국입니다.';
  if (
    s.army?.peace?.some(
      (p) => [from, to].includes(p.loser) || p.subjects?.some((id) => id === from || id === to),
    )
  )
    return '강화 협정이 진행 중입니다.';
}
export function declareWar(s: ConstructionState, c: ConstructionContext, from: string, to: string) {
  if (warDeclarationBlock(s, c, from, to)) return s;
  const r = s.resources!,
    a = r.nations[from],
    b = r.nations[to];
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
