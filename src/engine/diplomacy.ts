import type { ConstructionState, ConstructionContext } from '../types/construction';
import { enterWar, joinWars } from './subject-wars.ts';
import { factionLeader, notifyWarEntries } from './factions.ts';
import { guaranteesIndependence } from './guarantees.ts';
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
  if (s.germanFocus?.pact && [from, to].includes('GER') && [from, to].includes('SOV'))
    return '독소 불가침 협정이 발효 중입니다.';
  if (a.atWarWith.includes(to)) return '이미 교전 중입니다.';
  if (guaranteesIndependence(s, from, to)) return '독립을 보장한 국가입니다.';
  if (factionLeader(s, from) && factionLeader(s, from) === factionLeader(s, to))
    return '같은 세력입니다.';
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
  const side = (id: string) => s.army?.factions?.[factionLeader(s, id) ?? ''] ?? [id];
  let next = s;
  for (const ally of side(from)) for (const enemy of side(to)) next = enterWar(next, ally, enemy);
  if (next !== s) next = { ...next, worldTension: Math.min(100, (next.worldTension ?? 0) + 5) };
  return notifyWarEntries(s, joinWars(next, from), [from, to]);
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
