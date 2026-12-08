import { trainingTick } from '../engine/recruitment';
import { frontOrders } from '../engine/manchurian-front';
import { resolveCombatTick } from '../engine/army';
import { processResearchTick } from '../engine/research';
import { processBotTick } from '../engine/botAi';
import { processNationalCivics } from '../engine/national-civics';
import { constructionCashBlocked } from '../engine/economic-crises';
import { advanceResourceIndustry } from '../engine/industry-tick';
import { processConstructionTick } from '../engine/construction/tick';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { ResourceGameState } from '../types/resources';

export function advanceWorldTick(
  state: ConstructionState,
  context: ConstructionContext,
  allocation: number,
  playerId: string | null,
  resources: (state: ConstructionState) => ResourceGameState,
) {
  const arrears = playerId ? constructionCashBlocked(state, playerId) : false;
  let next = processResearchTick(processConstructionTick(state, context, allocation));
  next = trainingTick(next, context);
  next = resolveCombatTick(frontOrders(next, context, playerId), context);
  if (next.resources) next = advanceResourceIndustry(resources(next));
  if (playerId && next.resources) {
    next = processNationalCivics(resources(next), playerId, context.politicalStates ?? [], arrears);
    return processBotTick(resources(next), context, playerId).state;
  }
  return next;
}
