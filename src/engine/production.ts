import { getEquipmentBaseStats } from './equipment-models.ts';
import { getScienceModifiers } from './science-tech.ts';
import { economySpeed } from './economy.ts';
import {
  EQUIPMENT,
  type EquipmentType,
  type ProductionLine,
  type ProductionState,
} from '../types/production.ts';
import type { ResourceAmounts, ResourceGameState } from '../types/resources';
import { emptyResources, TRADE_LAWS } from '../data/resources.ts';
import { eventModifier } from './weekly-effects.ts';
import { calculateNationalResources, prepareResourceEconomy } from './resources.ts';
import { occupationEfficiency } from './occupation.ts';
export const equipment = {
  INFANTRY_EQ: { name: '보병 장비', cost: 2, needs: [1, 0, 0] },
  ARTILLERY: { name: '야포', cost: 4, needs: [2, 0, 0] },
  SUPPORT_EQ: { name: '지원 장비', cost: 3, needs: [1, 0, 1] },
  ARMOR: { name: '장갑 장비', cost: 10, needs: [2, 1, 1] },
  FIGHTER: { name: '전투기', cost: 12, needs: [0, 1, 2] },
  CONVOY: { name: '수송선', cost: 8, needs: [2, 0, 0] },
  BOMBER: { name: '폭격기', cost: 18, needs: [0, 2, 2] },
};
const inputs = ['STEEL', 'OIL', 'RARE_METALS'] as const;
export const emptyProduction = (): ProductionState => ({ nextId: 1, lines: [], equipmentStockpile: {} });
export function factoryPools(game: ResourceGameState) {
  if (game.factoryPools) return game.factoryPools;
  const rates = new Map<string, number[]>();
  for (const p of Object.values(game.provinces)) {
    const factories = game.construction.provinces[p.id]?.factorySlots;
    if (!factories?.length) continue;
    const rate =
      (factories.some((f) => f.type === 'POWER_STATION') ? 1.2 : 1) *
      occupationEfficiency(game.construction, p.id, p.controllerId, p.stateId, p.cores);
    if (!rate) continue;
    for (const factory of factories) {
      if (factory.type !== 'SHIPYARD' && factory.type !== 'MILITARY_ARSENAL') continue;
      const key = p.controllerId + (factory.type === 'SHIPYARD' ? ':sea' : '');
      const list = rates.get(key) ?? [];
      list.push(rate);
      rates.set(key, list);
    }
  }
  for (const list of rates.values()) list.sort((a, b) => b - a);
  return rates;
}
export function factoryOutputs(
  game: ResourceGameState,
  nation: string,
  naval = false,
  pools = factoryPools(game),
) {
  return pools.get(nation + (naval ? ':sea' : '')) ?? [];
}
export const factoryEfficiency = (count: number) => (count ? 1 / (1 + (count - 1) * 0.065) : 0);
export function productionPlan(
  nation: string,
  game: ResourceGameState,
  state: ProductionState,
  market = prepareResourceEconomy(game),
  pools = factoryPools(game),
) {
  const economy = game.construction.economy?.[nation];
  const tick = game.construction.tick;
  const science = getScienceModifiers(game.construction, nation);
  const factories = factoryOutputs(game, nation, false, pools),
    ledger = calculateNationalResources(nation, game, market);
  const supply = inputs.map((r) =>
    Math.max(0, ledger[r].net + (game.resources.nations[nation]?.stockpile[r] ?? 0) * 4),
  );
  const demand = emptyResources(),
    consumed = emptyResources();
  const yards = factoryOutputs(game, nation, true, pools);
  let used = 0,
    usedYards = 0;
  const lines = state.lines
    .filter((l) => l.nationId === nation)
    .map((line) => {
      const naval = line.equipmentType === 'CONVOY';
      const pool = naval ? yards : factories,
        start = naval ? usedYards : used;
      const assignedFactories = Math.min(line.assignedFactories, pool.length - start);
      const output = pool.slice(start, start + assignedFactories).reduce((a, b) => a + b, 0);
      if (naval) usedYards += assignedFactories;
      else used += assignedFactories;
      const requested = equipment[line.equipmentType].needs.map((n) => n * assignedFactories);
      const coverage = Math.min(1, ...requested.map((n, i) => (n ? supply[i] / n : 1)));
      inputs.forEach((r, i) => {
        demand[r] += requested[i];
        consumed[r] += requested[i] * coverage;
        supply[i] -= requested[i] * coverage;
      });
      const cost =
        line.equipmentType === 'CONVOY'
          ? equipment.CONVOY.cost
          : getEquipmentBaseStats(line.equipmentType, line.modelLevel ?? 1).costIC;
      const efficiency = line.efficiency * factoryEfficiency(assignedFactories);
      return {
        efficiency,
        line: { ...line, assignedFactories },
        coverage,
        cost,
        daily:
          (output *
            5 *
            (1 + (science.factoryOutputBonus ?? 0)) *
            (game.construction.economy?.[nation]?.policies.includes('DEFICIT_BONDS') ? 1.2 : 1) *
            efficiency *
            Math.max(0, 1 + eventModifier(economy, tick, 'production')) *
            (1 - 0.75 * (1 - coverage) * (1 - eventModifier(economy, tick, 'shortage')))) /
          cost,
      };
    });
  return { lines, factories, yards, usedYards, used, demand, consumed, ledger };
}
export function calculateResourceBalance(
  nation: string,
  game: ResourceGameState,
  state: ProductionState,
) {
  const plan = productionPlan(nation, game, state);
  return Object.fromEntries(
    inputs.map((r) => [
      r,
      {
        net: plan.ledger[r].net - plan.demand[r],
        fulfillment: plan.demand[r] ? plan.consumed[r] / plan.demand[r] : 1,
      },
    ]),
  );
}
export function processProductionTick(
  game: ResourceGameState,
  state: ProductionState,
  paused = new Set<string>(),
  market = prepareResourceEconomy(game),
) {
  const stock = { ...state.equipmentStockpile },
    variants = { ...state.variantStockpile },
    consumption: Record<string, ResourceAmounts> = {};
  const convoys: Record<string, number> = {};
  const updates = new Map<number, ProductionLine>();
  const pools = factoryPools(game);
  for (const nation of new Set(state.lines.map((l) => l.nationId))) {
    if (paused.has(nation)) continue;
    const plan = productionPlan(nation, game, state, market, pools);
    const law = game.resources.nations[nation]?.law ?? 'CLOSED_ECONOMY';
    consumption[nation] = plan.consumed;
    const warehouse = (stock[nation] = { ...stock[nation] });
    const models = (variants[nation] = { ...variants[nation] });
    const cap = 1 + (getScienceModifiers(game.construction, nation).efficiencyCapBonus ?? 0);
    for (const { line, cost, daily } of plan.lines) {
      const progress = line.progressIC + (daily * cost) / 4;
      const completed = Math.floor(progress / cost);
      const key = line.equipmentType;
      warehouse[key] = (warehouse[key] ?? 0) + completed;
      if (completed > 0 && line.equipmentType !== 'CONVOY') {
        const model = `${key}:${line.modelLevel ?? 1}` as const;
        models[model] = (models[model] ?? 0) + completed;
      }
      if (line.equipmentType === 'CONVOY') convoys[nation] = (convoys[nation] ?? 0) + completed;
      updates.set(line.id, {
        ...line,
        progressIC: progress - completed * cost,
        efficiency: Math.min(
          cap,
          line.efficiency + (line.assignedFactories ? 0.0005 * (1 + TRADE_LAWS[law].production) : 0),
        ),
      });
    }
  }
  return {
    state: {
      ...state,
      lines: state.lines.map((l) => updates.get(l.id) ?? l),
      equipmentStockpile: stock,
      variantStockpile: variants,
    },
    consumption,
    convoys,
  };
}
export function addProductionLine(
  state: ProductionState,
  nationId: string,
  equipmentType: EquipmentType,
  modelLevel = 1,
) {
  if (!EQUIPMENT.includes(equipmentType) || state.lines.length >= 500) return state;
  return {
    ...state,
    nextId: state.nextId + 1,
    lines: [
      ...state.lines,
      {
        id: state.nextId,
        nationId,
        equipmentType,
        modelLevel: equipmentType === 'CONVOY' ? 1 : modelLevel,
        assignedFactories: 0,
        efficiency: 0.1,
        progressIC: 0,
      },
    ],
  };
}
export function adjustLineFactories(
  state: ProductionState,
  nation: string,
  id: number,
  delta: number,
  available: number,
) {
  const line = state.lines.find((entry) => entry.id === id && entry.nationId === nation);
  if (!line || !delta) return state;
  const requested = Math.max(0, (line.requestedFactories ?? line.assignedFactories) + delta);
  const assignedFactories = Math.min(requested, line.assignedFactories + Math.max(0, available));
  const updated = { ...line, assignedFactories };
  if (requested > assignedFactories) updated.requestedFactories = requested;
  else delete updated.requestedFactories;
  return {
    ...state,
    lines: state.lines.map((entry) => (entry === line ? updated : entry)),
  };
}
export function moveLineDown(state: ProductionState, nation: string, id: number) {
  const i = state.lines.findIndex((l) => l.id === id && l.nationId === nation);
  const j = state.lines.findIndex((l, index) => index > i && l.nationId === nation);
  if (i < 0 || j < 0) return state;
  const lines = [...state.lines];
  [lines[i], lines[j]] = [lines[j], lines[i]];
  return { ...state, lines };
}
export function removeProductionLine(state: ProductionState, nation: string, id: number) {
  return { ...state, lines: state.lines.filter((l) => l.id !== id || l.nationId !== nation) };
}

export function retoolLine(
  state: ProductionState,
  nation: string,
  id: number,
  type: EquipmentType,
  modelLevel = 1,
  retention = 0.35,
) {
  if (!EQUIPMENT.includes(type)) return state;
  return {
    ...state,
    lines: state.lines.map((l) =>
      l.id === id &&
      l.nationId === nation &&
      (l.equipmentType !== type || (l.modelLevel ?? 1) !== modelLevel)
        ? {
            ...l,
            equipmentType: type,
            modelLevel,
            efficiency: Math.max(0.1, l.efficiency * retention),
            progressIC: 0,
          }
        : l,
    ),
  };
}
export function clampProductionFactories(
  game: ResourceGameState,
  state: ProductionState,
): ProductionState {
  if (!state.lines.length) return state;
  const pools = factoryPools(game);
  const remaining = new Map<string, number>();
  const poolKey = (line: ProductionLine) =>
    line.nationId + (line.equipmentType === 'CONVOY' ? ':naval' : ':land');
  let changed = false;
  const clamped = state.lines.map((line) => {
    const naval = line.equipmentType === 'CONVOY';
    const key = poolKey(line);
    const available = remaining.get(key) ?? factoryOutputs(game, line.nationId, naval, pools).length;
    const assignedFactories = Math.min(available, line.assignedFactories);
    remaining.set(key, available - assignedFactories);
    if (assignedFactories === line.assignedFactories) return line;
    changed = true;
    return { ...line, assignedFactories };
  });
  const lines = clamped.map((line) => {
    if (line.requestedFactories === undefined) return line;
    const key = poolKey(line);
    const available = remaining.get(key) ?? 0;
    const supplied = Math.max(0, Math.min(available, line.requestedFactories - line.assignedFactories));
    if (!supplied) return line;
    changed = true;
    remaining.set(key, available - supplied);
    const updated = { ...line, assignedFactories: line.assignedFactories + supplied };
    if (updated.assignedFactories === line.requestedFactories) delete updated.requestedFactories;
    return updated;
  });
  return changed ? { ...state, lines } : state;
}
