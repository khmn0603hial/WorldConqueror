import type { ConstructionState, ConstructionContext } from '../types/construction';
import { enterWar, joinWars } from './subject-wars.ts';
import { factionLeader, notifyWarEntries } from './factions.ts';
import { guaranteesIndependence } from './guarantees.ts';
import { nonAggression, sovietPolishPair } from './partition-pacts.ts';
import { hasWarJustification } from './war-justifications.ts';
export function eliminated(s: ConstructionState, c: ConstructionContext, id: string) {
  if (!s.army?.annexed || !s.army.defeated?.includes(id)) return false;
  const owns = (p: { id: string; ownerId: string }) => (s.army!.annexed?.[p.id] ?? p.ownerId) === id;
  return ![...c.profiles.values()].some(owns);
}
export function warTargetBlock(s: ConstructionState, c: ConstructionContext, from: string, to: string) {
  const r = s.resources,
    a = r?.nations[from],
    b = r?.nations[to];
  if (!a || !b || from === to || eliminated(s, c, from) || eliminated(s, c, to))
    return '선전포고할 수 없는 국가입니다.';
  if (nonAggression(s, from, to)) return '불가침 조약이 발효 중입니다.';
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
export function warDeclarationBlock(
  s: ConstructionState,
  c: ConstructionContext,
  from: string,
  to: string,
) {
  return (
    warTargetBlock(s, c, from, to) ??
    (hasWarJustification(s, from, to)
      ? undefined
      : '의회에서 이 국가에 대한 전쟁명분을 승인받아야 합니다.')
  );
}
export function declareWar(
  s: ConstructionState,
  c: ConstructionContext,
  from: string,
  to: string,
  player: string | null = from,
) {
  if (warDeclarationBlock(s, c, from, to)) return s;
  const side = (id: string) => s.army?.factions?.[factionLeader(s, id) ?? ''] ?? [id];
  let next = s;
  if (
    sovietPolishPair(from, to) &&
    (s.germanFocus?.pact || s.army?.europe?.separatePolishWar || s.army?.europe?.historicalStart)
  )
    next = enterWar(next, from, to);
  else for (const ally of side(from)) for (const enemy of side(to)) next = enterWar(next, ally, enemy);
  if (next !== s) {
    const government = next.politics![from];
    next = {
      ...next,
      worldTension: Math.min(100, (next.worldTension ?? 0) + 5),
      politics: {
        ...next.politics,
        [from]: {
          ...government,
          warJustifications: government.warJustifications!.filter((id) => id !== to),
        },
      },
    };
  }
  return notifyWarEntries(s, joinWars(next, player), [from, to]);
}
export { divisionVisible } from './division-intelligence.ts';
