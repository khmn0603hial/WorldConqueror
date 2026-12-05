import { recordEconomicHistory } from './economy-history.ts';
import { processAppointmentRisk } from './characters.ts';
import { processRegionalPolitics } from './regional-politics.ts';
import { processPoliticsTick } from './politics-tick.ts';
import { processEconomyTick } from './economy.ts';
import { processEconomicCrises } from './economic-crises.ts';
import { evaluateWeeklyEvents } from './weekly-events.ts';
import type { ResourceGameState } from '../types/resources';
import type { State } from '../types/world';

export function processNationalCivics(
  game: ResourceGameState,
  id: string,
  regions: readonly State[],
  arrears: boolean,
) {
  let state = processEconomyTick(game.construction, id);
  state = processRegionalPolitics(state, id, regions);
  state = processPoliticsTick(state, id);
  state = processAppointmentRisk(state, id, regions);
  const current = { ...game, construction: state, resources: state.resources ?? game.resources };
  state = processEconomicCrises(current, id, regions, arrears);
  return recordEconomicHistory(
    evaluateWeeklyEvents({ ...current, construction: state }, id, regions),
    id,
  );
}
