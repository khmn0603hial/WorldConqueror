import type { ConstructionContext } from '../types/construction';
import { reinforceDivisions } from './reinforcement.ts';
import { stopDepletedImports } from './trade-depletion.ts';
import type { ResourceGameState } from '../types/resources';
import { chargeFee, feeCost, maintenancePerDay } from './treasury.ts';
import { emptyProduction, processProductionTick } from './production.ts';
import { prepareResourceEconomy, processResourceTick } from './resources.ts';

export function advanceResourceIndustry(game: ResourceGameState, c?: ConstructionContext) {
  let state = stopDepletedImports(game);
  game = { ...game, construction: state, resources: state.resources ?? game.resources };
  const paused = new Set<string>();
  for (const id of Object.keys(game.resources.nations)) {
    const due = maintenancePerDay(state, id) / 4;
    if (!due) continue;
    const paid = chargeFee(state, id, 'maintenance', due / feeCost(state, id, 'maintenance'));
    if (paid) state = paid;
    else paused.add(id);
  }
  const updated = { ...game, construction: state, resources: state.resources ?? game.resources };
  const market = prepareResourceEconomy(updated);
  const production = processProductionTick(
    updated,
    state.production ?? emptyProduction(),
    paused,
    market,
  );
  const resources = processResourceTick(updated, production.consumption, market).state;
  for (const [id, count] of Object.entries(production.convoys)) {
    const nation = resources.nations[id];
    if (nation && count)
      resources.nations[id] = { ...nation, convoys: Math.min(1e6, nation.convoys + count) };
  }
  const settled = reinforceDivisions({ ...state, resources, production: production.state }, c);
  return stopDepletedImports({ ...game, construction: settled, resources });
}
