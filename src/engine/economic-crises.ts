import { announce, eventState } from './coalitions.ts';
import { initialEconomy, stateIndustry } from './economy.ts';
import { calculateNationalResources } from './resources.ts';
import { chargeFee, feeCost } from './treasury.ts';
import type { ConstructionState } from '../types/construction';
import { CRISIS_KINDS } from '../types/economy.ts';
import type { CrisisKind } from '../types/economy';
import type { PoliticalEvent } from '../types/political-events';
import type { PoliticsState } from '../types/politics';
import type { ResourceGameState } from '../types/resources';
import type { State } from '../types/world';

const crisisTicks: Record<CrisisKind, number> = { arrears: 28, food_crisis: 20, strike: 28 };

export function constructionCashBlocked(state: ConstructionState, id: string) {
  return (
    (state.resources?.nations[id]?.treasury ?? Infinity) + 1e-9 <
      feeCost(state, id, 'constructionUpkeep') &&
    state.queue.some((job) => job.nationId === id && job.operation !== 'demolish')
  );
}

export function processEconomicCrises(
  game: ResourceGameState,
  id: string,
  regions: readonly State[],
  arrears: boolean,
) {
  const state = game.construction;
  const nation = game.resources.nations[id];
  let politics = state.politics?.[id];
  if (!nation || !politics) return state;
  let economy = state.economy?.[id] ?? initialEconomy(id);
  const crises = { ...economy.crises };
  const food = calculateNationalResources(id, game).RATIONS;
  const daysOfFood = food.net < 0 ? nation.stockpile.RATIONS / -food.net : Infinity;
  const unemployment = state.nations[id]?.unemployment ?? 0;
  const strikeCandidates =
    unemployment >= 40 && !((economy.workStoppage?.until ?? 0) > state.tick)
      ? regions.filter(
          (region) =>
            region.controllerId === id &&
            region.ownerId === id &&
            (politics!.regional?.[region.id]?.risk ?? 10) + (unemployment - 40) * 0.8 >= 60 &&
            stateIndustry(state, region.provinceIds) >= 5,
        )
      : [];
  const strike =
    strikeCandidates.find((region) => region.id === crises.strike?.stateId) ??
    strikeCandidates.reduce<State | undefined>(
      (highest, region) =>
        !highest ||
        (politics!.regional?.[region.id]?.risk ?? 10) > (politics!.regional?.[highest.id]?.risk ?? 10)
          ? region
          : highest,
      undefined,
    );
  const active = { arrears, food_crisis: daysOfFood < 10, strike: !!strike };
  for (const kind of CRISIS_KINDS) {
    if (!active[kind]) {
      delete crises[kind];
      continue;
    }
    const stateId = kind === 'strike' ? strike?.id : undefined;
    const incident = crises[kind]?.stateId === stateId ? crises[kind] : undefined;
    const next = incident ?? { since: state.tick, stateId };
    const pending = eventState(politics).history.some(
      (event) => event.kind === kind && !event.status && event.crisis?.stateId === stateId,
    );
    if (!next.announced && !pending && state.tick - next.since + 1 >= crisisTicks[kind]) {
      const relief = kind === 'food_crisis' ? Math.ceil(Math.max(14, 7 * food.consumption)) : undefined;
      politics = announce(politics, kind, state.tick, undefined, undefined, { stateId, relief });
      crises[kind] = { ...next, announced: true };
      if (kind === 'strike' && stateId)
        economy = { ...economy, workStoppage: { stateId, until: state.tick + 56 } };
    } else {
      crises[kind] = next;
    }
  }
  return {
    ...state,
    economy: { ...state.economy, [id]: { ...economy, crises } },
    politics: { ...state.politics, [id]: politics },
  };
}

export function applyCrisisChoice(
  state: ConstructionState,
  id: string,
  politics: PoliticsState,
  event: PoliticalEvent,
  answer: 'yes' | 'no',
) {
  const paying = answer === 'yes' && event.kind !== 'arrears';
  const paid = paying ? chargeFee(state, id, 'crisisRelief', 1) : state;
  if (!paid) return state;
  const economy = { ...(paid.economy?.[id] ?? initialEconomy(id)) };
  const resources = paid.resources;
  const nation = resources?.nations[id];
  let updatedNation = nation;
  if (event.kind === 'arrears' && answer === 'yes' && nation) {
    economy.inflation = Math.min(99.9, economy.inflation + 10);
    updatedNation = { ...nation, treasury: Math.min(1e9, nation.treasury + 600) };
  }
  if (event.kind === 'food_crisis') {
    if (answer === 'yes' && nation) {
      updatedNation = {
        ...nation,
        stockpile: {
          ...nation.stockpile,
          RATIONS: Math.min(1e9, nation.stockpile.RATIONS + (event.crisis?.relief ?? 0)),
        },
      };
    } else {
      economy.rationingUntil = paid.tick + 120;
      politics = { ...politics, legitimacy: Math.max(0, politics.legitimacy - 5) };
    }
  }
  const stateId = event.crisis?.stateId;
  if (event.kind === 'strike' && stateId) {
    const region = politics.regional?.[stateId];
    if (region)
      politics = {
        ...politics,
        regional: {
          ...politics.regional,
          [stateId]: { ...region, risk: Math.max(0, region.risk - (answer === 'yes' ? 25 : 15)) },
        },
      };
    if (answer === 'no') economy.workStoppage = { stateId, until: paid.tick + 56 };
    else if (economy.workStoppage?.stateId === stateId) economy.workStoppage = undefined;
  }
  return {
    ...paid,
    economy: { ...paid.economy, [id]: economy },
    politics: { ...paid.politics, [id]: politics },
    resources:
      resources && updatedNation && updatedNation !== nation
        ? { ...resources, nations: { ...resources.nations, [id]: updatedNation } }
        : resources,
  };
}
