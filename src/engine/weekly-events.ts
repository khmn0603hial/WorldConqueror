import { productionPlan } from './production.ts';
import { assignedPeople } from './characters.ts';
import { announce, eventState } from './coalitions.ts';
import { calculateNationalResources } from './resources.ts';
import { stateIndustry } from './economy.ts';
import { chamber } from './parliament.ts';
import type { ResourceGameState, ResourceType } from '../types/resources';
import type { State } from '../types/world';
import type { PoliticalEvent } from '../types/political-events';
import type { WeeklyEventKind } from '../types/weekly-events';

export function evaluateWeeklyEvents(
  game: ResourceGameState,
  id: string,
  regions: readonly State[],
  phase = 0,
) {
  const state = game.construction;
  const tick = state.tick;
  const politics = state.politics?.[id];
  const nation = game.resources.nations[id];
  const economy = state.economy?.[id];
  if (!tick || tick % 28 !== phase || tick >= 16 * 365.25 * 4 || !politics || !nation || !economy)
    return state;
  const saved = politics.weekly ?? {};
  const plan = state.production ? productionPlan(id, game, state.production) : undefined;
  const ledger = plan?.ledger ?? calculateNationalResources(id, game);
  const net = (key: ResourceType) => ledger[key].net - (plan?.demand[key] ?? 0);
  const critical = (['STEEL', 'OIL', 'RARE_METALS'] as const)
    .filter((key) => net(key) < 0)
    .sort((a, b) => net(a) - net(b))[0];
  const deficitSince = critical ? (saved.deficitSince ?? tick) : undefined;
  const warSince = nation.atWarWith.length ? (saved.warSince ?? tick) : undefined;
  const unemployment = state.nations[id]?.unemployment ?? 0;
  const regional = politics.regional ?? {};
  const troubled = Object.values(regional).filter((r) => r.risk >= 65).length;
  const ruler = politics.rulingBloc ?? 1;
  const commander = assignedPeople(state, id).find((p) => p.role === 'military' && p.ideology !== ruler);
  const industrial = regions.find(
    (region) => region.controllerId === id && stateIndustry(state, region.provinceIds) >= 5,
  );
  const seaShortage = game.resources.deals.some(
    (deal) => deal.importerId === id && deal.routeType === 'SEA' && nation.seaEfficiency < 0.5,
  );
  const hasCoalition =
    !politics.parliamentAbolished &&
    (politics.coalition.length > 0 || (saved.coalitionConflict?.length ?? 0) > 0);
  const conflict = saved.coalitionConflict ?? [];
  const priorEvents = eventState(politics).history;
  const bankRun =
    economy.inflation >= 100 ||
    economy.crashTicks > 0 ||
    (saved.crashReviewAt !== undefined && tick >= saved.crashReviewAt && economy.inflation >= 70);
  const candidates: [WeeklyEventKind, boolean, PoliticalEvent['crisis']?][] = [
    ['general_strike', unemployment >= 100 || (troubled >= 2 && politics.militancy[0] >= 35)],
    ['financial_crash', bankRun],
    ['military_coup', politics.legitimacy < 20 && !!commander],
    ['constitutional_crisis', (saved.decrees ?? 0) >= 2],
    ['coalition_crisis', hasCoalition && (conflict.length > 0 || politics.legitimacy < 35)],
    ['street_clashes', politics.militancy[0] >= 40 && politics.militancy[3] >= 40],
    ['convoy_shortage', seaShortage],
    ['depression_recovery', economy.law === 'DEPRESSION' && unemployment <= 12],
    ['war_bonds', warSince !== undefined && tick - warSince <= 120 && politics.legitimacy >= 50],
    [
      'resource_black_market',
      nation.law === 'CLOSED_ECONOMY' || (deficitSince !== undefined && tick - deficitSince >= 120),
      { resource: (critical ?? 'STEEL') as ResourceType },
    ],
    ['hunger_march', unemployment >= 20 || nation.stockpile.RATIONS <= 0],
    [
      'industrial_accident',
      !!industrial &&
        (['WAR_ECONOMY', 'TOTAL_MOB'].includes(economy.law) ||
          industrial.provinceIds.some(
            (province) => (state.provinces[province]?.factorySlots.length ?? 0) >= 4,
          )),
      { stateId: industrial?.id },
    ],
  ];
  const candidate = candidates.find(
    ([kind, condition]) =>
      condition &&
      ((saved.cooldowns?.[kind] ?? 0) <= tick ||
        (kind === 'financial_crash' &&
          saved.crashReviewAt !== undefined &&
          tick >= saved.crashReviewAt)) &&
      !priorEvents.some((event) => event.kind === kind && !event.status),
  );
  const weekly = { ...saved, deficitSince, warSince };
  let next = { ...politics, weekly };
  if (candidate) {
    const [kind, , payload] = candidate;
    next = {
      ...announce(next, kind, tick, undefined, undefined, payload),
      weekly: { ...weekly, cooldowns: { ...weekly.cooldowns, [kind]: tick + 480 } },
    };
  }
  return { ...state, politics: { ...state.politics, [id]: next } };
}
