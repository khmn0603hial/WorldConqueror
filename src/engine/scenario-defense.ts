import type { ConstructionContext, ConstructionState } from '../types/construction';
import { planBotFronts } from './bot-fronts.ts';

export function seedBorderDefense(
  s: ConstructionState,
  c: ConstructionContext,
  player: string | null,
  onlyNation?: string,
) {
  return planBotFronts(s, c, player, onlyNation, true);
}
