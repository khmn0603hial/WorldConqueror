import { europeWarTick } from '../engine/europe-war';
import { advanceGermanFocus } from '../engine/german-focus';
import { scenarioDiplomacy } from '../engine/scenario-diplomacy';
import { advanceBotTechnology } from '../engine/bot-technology';
import { relocateCapitals } from '../engine/capitals';
import { occupationTick } from '../engine/occupation';
import { replenishPersonnel } from '../engine/personnel';
import { supplyTick } from '../engine/supply';
import { planBotFronts } from '../engine/bot-fronts';
import { declarePreparedBotWars } from '../engine/bot-war-declarations';
import { advanceFrontPlans, refreshFronts } from '../engine/front-plans';
import { peaceTick } from '../engine/peace';
import { joinWars } from '../engine/subject-wars';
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
  let next = scenarioDiplomacy(processResearchTick(processConstructionTick(state, context, allocation)));
  next = europeWarTick(next, context, playerId);
  next = supplyTick(next, context);
  next = planBotFronts(joinWars(next, playerId), context, playerId);
  next = declarePreparedBotWars(next, context, playerId);
  next = advanceFrontPlans(next, context);
  next = peaceTick(
    relocateCapitals(resolveCombatTick(frontOrders(next, context, playerId), context), context),
    context,
    playerId,
  );
  next = advanceGermanFocus(refreshFronts(next, context), context, playerId);
  if (next.resources) next = advanceResourceIndustry(resources(next), context);
  next = advanceBotTechnology(occupationTick(next, context), context, playerId, resources);
  next = trainingTick(replenishPersonnel(next, context), context);
  if (playerId && next.resources) {
    next = processNationalCivics(resources(next), playerId, context.politicalStates ?? [], arrears);
  }
  return next.resources ? processBotTick(resources(next), context, playerId).state : next;
}
