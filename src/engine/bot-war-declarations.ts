import type { ConstructionContext, ConstructionState } from '../types/construction';
import { declareWar, warTargetBlock } from './diplomacy.ts';
import { frontage } from './front-plans.ts';
import { relation } from './movement-geography.ts';

export function declarePreparedBotWars(
  state: ConstructionState,
  context: ConstructionContext,
  player: string | null,
) {
  if (state.tick % 4 || !state.army) return state;
  let next = state;
  for (const [nation, government] of Object.entries(state.politics ?? {})) {
    if (nation === player || !government.warJustifications?.length) continue;
    const units = next.army!.corps.filter((unit) => unit.nation === nation);
    if (!units.length) continue;
    for (const target of government.warJustifications) {
      if (warTargetBlock(next, context, nation, target)) continue;
      const plans = new Map(
        next
          .army!.groups?.filter((group) => group.nation === nation && group.plan?.opponent === target)
          .map((group) => [group.id, new Set(group.plan!.front)]),
      );
      const assigned = units.filter((unit) => unit.group != null && plans.has(unit.group));
      const ready = assigned.length
        ? assigned.every((unit) => plans.get(unit.group!)!.has(unit.location))
        : !frontage(next, context, nation).get(target)?.length &&
          units.some((unit) => !unit.march && relation(next, context, nation, unit.location) === 'home');
      if (!ready) continue;
      next = declareWar(next, context, nation, target, player);
    }
  }
  return next;
}
