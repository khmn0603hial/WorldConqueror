import { germanRearmament } from './german-rearmament.ts';
import { botLogistics } from './bot-logistics.ts';
import { queueRail } from './railway.ts';
import { subjectTrade } from '../data/subjects.ts';
import { BUILDING_CATALOG } from '../data/buildings.ts';
import { RESOURCE_TYPES, TRADE_PRICE } from '../data/resources.ts';
import type { AIPersonality, BotActionPlan, BotDecisionLog } from '../types/ai';
import type {
  BuildingType,
  ConstructionContext,
  ConstructionState,
  ProvinceProfile,
} from '../types/construction';
import type { ResourceGameState } from '../types/resources';
import { enqueuePaidBuild } from './construction/paid-queue.ts';
import { provinceState } from './construction/state.ts';
import { economyAllocation, initialEconomy, processEconomyTick, toggleFiscalPolicy } from './economy.ts';
import { eventState } from './coalitions.ts';
import { isChoiceEvent } from '../types/political-events.ts';
import { isWeeklyEvent } from '../types/weekly-events.ts';
import { weeklyBriefs } from '../data/weekly-events.ts';
import { proposeBill, resolveGovernmentEvent } from './politics.ts';
import { processPoliticsTick } from './politics-tick.ts';
import { evaluateWeeklyEvents } from './weekly-events.ts';
import { processEconomicCrises } from './economic-crises.ts';
import { adjustTradeDeal, calculateNationalResources, prepareResourceEconomy } from './resources.ts';
import { chargeFee, feeCost } from './treasury.ts';

export function botPersonality(id: string): AIPersonality {
  const seed = Array.from(id).reduce((hash, ch) => Math.imul(hash, 31) + ch.charCodeAt(0), 17);
  const value = (mix: number) => 25 + ((Math.imul(seed, mix) >>> 0) % 51);
  return {
    aggression: value(131),
    industrialFocus: value(271),
    diplomaticCaution: value(401),
    navalAirBias: value(541),
  };
}

function dailyPlans(
  game: ResourceGameState,
  context: ConstructionContext,
  id: string,
  profiles: ProvinceProfile[],
  market: ReturnType<typeof prepareResourceEconomy>,
  weekly: boolean,
) {
  const { construction: state } = game,
    nation = game.resources.nations[id];
  const economy = state.economy?.[id] ?? initialEconomy(id);
  const ledger = calculateNationalResources(id, game, market);
  const style = botPersonality(id);
  const rearming = germanRearmament(state, id);
  const candidates: BotActionPlan[] = [];
  const foodDays = nation.stockpile.RATIONS / Math.max(1, ledger.RATIONS.consumption);
  const shortages = {
    RATIONS: foodDays < 15 && ledger.RATIONS.net < 0,
    OIL: ledger.OIL.net < 0,
    STEEL: ledger.STEEL.net < 0,
    RARE_METALS: ledger.RARE_METALS.net < 0,
  };
  if (
    nation.treasury + 1e-9 >= feeCost(state, id, 'construction') &&
    !state.queue.some((job) => job.nationId === id) &&
    economyAllocation(state, context, id).available
  ) {
    if (weekly) candidates.push(...botLogistics(state, context, id));
    for (const profile of profiles) {
      const p = provinceState(state, context, profile.id);
      const land = game.provinces[profile.id];
      const add = (building: BuildingType, score: number, reason: string) => {
        candidates.push({
          kind: 'build',
          provinceId: profile.id,
          building,
          score: score + p.infrastructure,
          reason,
        });
      };
      add(
        'CIVILIAN_COMPLEX',
        24 + style.industrialFocus / 2 + (profile.industryWeight ?? 0),
        '민수 기반 확장',
      );
      if ((rearming || nation.atWarWith.length) && !shortages.STEEL)
        add('MILITARY_ARSENAL', (rearming ? 108 : 76) + style.industrialFocus / 5, '군수 생산 확장');
      if (p.infrastructure < 5)
        add('INFRASTRUCTURE', 26 + p.factorySlots.length * 4, '시설 수용력 확장');
      if (shortages.RATIONS && land?.farmland) add('FARM', 110, '식량 비축 부족');
      if (shortages.OIL) add('SYNTHETIC_PLANT', 75, '석유 적자');
      if ((shortages.STEEL || shortages.RARE_METALS) && p.deposits.length)
        add('HEAVY_SMELTER', 78, '광물 적자');
    }
  }
  for (const resource of RESOURCE_TYPES.filter((key) => shortages[key])) {
    if (game.resources.deals.some((d) => d.importerId === id && d.resourceType === resource)) continue;
    const exporters = Object.keys(game.resources.nations)
      .filter((other) => other !== id && game.resources.nations[other].law !== 'CLOSED_ECONOMY')
      .map((other) => ({ other, output: market.production[other]?.base[resource] ?? 0 }))
      .filter((entry) => entry.output >= TRADE_PRICE.units)
      .sort((a, b) => b.output - a.output)
      .slice(0, 4);
    for (const { other } of exporters)
      candidates.push({
        kind: 'trade',
        exporterId: other,
        resource,
        score: (resource === 'RATIONS' ? 140 : rearming ? 125 : 90) - style.diplomaticCaution / 8,
        reason: '비축 또는 자원 수지 보완',
      });
  }
  if (weekly) {
    if (economy.inflation >= 45 && !economy.policies.includes('AUSTERITY'))
      candidates.push({ kind: 'policy', policy: 'AUSTERITY', score: 85, reason: '인플레이션 완화' });
    if (shortages.RATIONS && nation.law !== 'CLOSED_ECONOMY')
      candidates.push({ kind: 'law', law: 'CLOSED_ECONOMY', score: 70, reason: '식량 수출 배정 축소' });
  }
  return candidates.sort((a, b) => b.score - a.score);
}

function execute(
  game: ResourceGameState,
  context: ConstructionContext,
  id: string,
  plan: BotActionPlan,
) {
  const state = game.construction;
  if (plan.kind === 'build') {
    if (!Object.hasOwn(BUILDING_CATALOG, plan.building)) return state;
    return enqueuePaidBuild(state, context, id, plan.provinceId, plan.building, false).state;
  }
  if (plan.kind === 'rail') {
    const next = queueRail(state, context, id, [plan.from, plan.to]);
    return next === state ? state : (chargeFee(next, id, 'construction', 1) ?? state);
  }
  if (plan.kind === 'law') return proposeBill(state, id, { category: 'trade', law: plan.law });
  if (plan.kind === 'policy') return toggleFiscalPolicy(state, id, plan.policy);
  const trade = adjustTradeDeal(id, plan.exporterId, plan.resource, TRADE_PRICE.units, game);
  return trade.ok
    ? (chargeFee(
        { ...state, resources: trade.state },
        id,
        'trade',
        subjectTrade(id, plan.exporterId, state.army) ? 0 : 1,
      ) ?? state)
    : state;
}

function botEvents(state: ConstructionState, context: ConstructionContext, id: string) {
  const politics = state.politics?.[id];
  if (!politics) return state;
  for (const event of eventState(politics).history) {
    if (
      event.status ||
      !isChoiceEvent(event.kind) ||
      event.kind === 'french_settlement' ||
      event.kind === 'exile_request'
    )
      continue;
    const treasury = state.resources?.nations[id]?.treasury ?? 0;
    const requiresYes = isWeeklyEvent(event.kind) && !weeklyBriefs[event.kind].no;
    const preferYes =
      requiresYes ||
      event.kind === 'arrears' ||
      event.kind === 'factory_sale' ||
      event.kind === 'financial_crash' ||
      (event.kind !== 'ai_vote' && treasury > 400);
    const answer = preferYes ? 'yes' : 'no';
    const next = resolveGovernmentEvent(state, id, event.id, answer, context);
    state =
      next === state && !requiresYes
        ? resolveGovernmentEvent(state, id, event.id, preferYes ? 'no' : 'yes', context)
        : next;
  }
  return state;
}

export function processBotTick(
  game: ResourceGameState,
  context: ConstructionContext,
  playerId: string | null,
) {
  let state = game.construction;
  const tick = state.tick;
  const bots = Object.keys(game.resources.nations)
    .map((id, index) => ({ id, phase: index % 28 }))
    .filter(({ id }) => id !== playerId && !state.army?.defeated?.includes(id));
  const log: BotDecisionLog[] = [];
  for (const { id } of bots) if (state.politics?.[id]?.bill) state = processPoliticsTick(state, id);
  const daily = bots.filter(({ phase }) => tick % 4 === phase % 4);
  if (!daily.length) return { state, log };
  const profiles = new Map<string, ProvinceProfile[]>();
  for (const profile of context.profiles.values()) {
    const owner = game.provinces[profile.id]?.controllerId ?? profile.ownerId;
    if (!profiles.has(owner)) profiles.set(owner, []);
    profiles.get(owner)!.push(profile);
  }
  const market = prepareResourceEconomy(game);
  for (const { id, phase } of daily) {
    state = processEconomyTick(state, id);
    const weekly = tick % 28 === phase;
    if (weekly) {
      const regions = context.politicalStates ?? [];
      if (!state.politics?.[id]?.bill) state = processPoliticsTick(state, id);
      const current = { ...game, construction: state, resources: state.resources ?? game.resources };
      state = processEconomicCrises(current, id, regions, false);
      state = evaluateWeeklyEvents({ ...current, construction: state }, id, regions, phase);
      state = botEvents(state, context, id);
    }
    const current = { ...game, construction: state, resources: state.resources ?? game.resources };
    for (const action of dailyPlans(current, context, id, profiles.get(id) ?? [], market, weekly)) {
      const next = execute(current, context, id, action);
      if (next === state) continue;
      state = next;
      log.push({ nationId: id, tick, action });
      break;
    }
  }
  return { state, log };
}
