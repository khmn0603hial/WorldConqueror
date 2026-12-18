import { evaluateWeeklyEvents } from '../src/engine/weekly-events.ts';
import { processEconomicCrises } from '../src/engine/economic-crises.ts';
import { eventState } from '../src/engine/coalitions.ts';
import { resolveGovernmentEvent } from '../src/engine/politics.ts';
import { chargeFee, maintenancePerDay } from '../src/engine/treasury.ts';
import type { State } from '../src/types/world.ts';
import { initialPolitics } from '../src/engine/politics.ts';
import { convoyUsage } from '../src/engine/resource-routes.ts';
import { advanceResourceIndustry } from '../src/engine/industry-tick.ts';
import { initialEconomy, processEconomyTick, economyAllocation } from '../src/engine/economy.ts';
import { proposeBill, parliamentAction, processPoliticsTick } from '../src/engine/politics.ts';
import {
  addProductionLine,
  adjustLineFactories,
  clampProductionFactories,
  emptyProduction,
  processProductionTick,
  productionPlan,
} from '../src/engine/production.ts';
import { restoreProduction } from '../src/engine/production-save.ts';
import { restoreConstruction } from '../src/engine/construction/persistence.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustTradeDeal,
  calculateNationalResources,
  effectiveTradeDeals,
  processResourceTick,
  setTradeLaw,
  tradeCivilianIC,
} from '../src/engine/resources.ts';
import { newResourceNation, initializeResources } from '../src/engine/resource-setup.ts';
import { restoreResources } from '../src/engine/resource-persistence.ts';
import { assignedFactories, jobSpeed } from '../src/engine/construction/factory-economy.ts';
import { createConstructionState, provinceState } from '../src/engine/construction/state.ts';
import { EMPTY_COUNTS } from '../src/data/buildings.ts';
import { emptyResources } from '../src/data/resources.ts';
import type { ResourceGameState } from '../src/types/resources.ts';
import type { ConstructionContext } from '../src/types/construction.ts';
import { formatGameDate } from '../src/ui/clock-display.ts';
const context: ConstructionContext = {
  profiles: new Map(
    ['A', 'B', 'C'].map((id) => [
      id,
      {
        id,
        ownerId: id,
        name: id,
        urbanTier: 'METROPOLIS',
        isCoastal: id !== 'C',
        neighborIds: [],
      },
    ]),
  ),
};
function fixture(): ResourceGameState {
  const construction = createConstructionState();
  construction.factoryEconomyVersion = 1;
  for (const id of ['A', 'B', 'C']) {
    construction.provinces[id] = {
      ...provinceState(construction, context, id),
      works: { ...provinceState(construction, context, id).works, NAVAL_PORT: id === 'C' ? 0 : 1 },
    };
    construction.nations[id] = {
      creditIC: 0,
      steel: 0,
      unemployment: 20,
      buildingCounts: { ...EMPTY_COUNTS(), CIVILIAN_COMPLEX: 5 },
    };
  }
  const resources = {
    version: 1 as const,
    nextId: 1,
    deals: [],
    nations: Object.fromEntries(['A', 'B', 'C'].map((id) => [id, newResourceNation()])),
  };
  construction.resources = resources;
  return {
    construction,
    resources,
    landBorders: { A: ['B'], B: ['A', 'C'], C: ['B'] },
    provinces: Object.fromEntries(
      ['A', 'B', 'C'].map((id) => [
        id,
        {
          id,
          controllerId: id,
          coastal: id !== 'C',
          neighborIds: [],
          base: { ...emptyResources(), STEEL: 80, OIL: 16, RATIONS: 40 },
        },
      ]),
    ),
  };
}
function adopt(game: ResourceGameState, resources: ResourceGameState['resources']) {
  return { ...game, resources, construction: { ...game.construction, resources } };
}
test('Resource ledger uses controlled provinces, additive smelters, synthetic oil, laws and consumption', () => {
  const game = fixture();
  game.construction.provinces.A.factorySlots = [
    { id: 'f', type: 'HEAVY_SMELTER', completedAt: 0, costIC: 100 },
    { id: 's', type: 'SYNTHETIC_PLANT', completedAt: 0, costIC: 100 },
  ];
  game.resources.nations.A.consumption.STEEL = 120;
  const before = JSON.stringify(game),
    ledger = calculateNationalResources('A', game);
  assert.equal(ledger.STEEL.base, 96);
  assert.equal(ledger.STEEL.bonus, 48);
  assert.equal(ledger.STEEL.exports, 36);
  assert.equal(ledger.STEEL.net, -12);
  assert.ok(Math.abs(ledger.OIL.bonus - 9.6) < 1e-9);
  assert.equal(ledger.STEEL.shortage, true);
  assert.equal(JSON.stringify(game), before);
  const closed = adopt(game, setTradeLaw('A', 'CLOSED_ECONOMY', game).state);
  assert.equal(calculateNationalResources('A', closed).STEEL.net, 24);
  game.provinces.A.controllerId = 'B';
  assert.equal(calculateNationalResources('A', game).STEEL.base, 0);
});
test('Eight imports lease two factories and pay currency; cancellation frees construction immediately', () => {
  let game = fixture();
  const deal = adjustTradeDeal('A', 'B', 'STEEL', 8, game);
  assert.ok(deal.ok);
  game = adopt(game, deal.state);
  assert.equal(game.resources.deals[0].paidCivilianIC, 2);
  assert.equal(game.resources.deals[0].paidCurrencyPerDay, 0.5);
  game.construction.queue = [
    {
      id: 'j',
      nationId: 'A',
      provinceId: 'A',
      buildingType: 'FORTIFICATIONS',
      totalCostIC: 100,
      investedIC: 0,
    },
  ];
  assert.equal(assignedFactories(game.construction, context).get('j'), 3);
  assert.equal(jobSpeed(game.construction, context, 'j', 3), 3 * 0.0625 * 1.45 * 1.05);
  const next = processResourceTick(game);
  assert.equal(next.state.nations.A.treasury, 1000 + 0.25 / 4 - 0.125);
  assert.equal(next.state.nations.B.treasury, 1000 + 0.25 / 4 + 0.125);
  assert.equal(calculateNationalResources('A', game).STEEL.imports, 8);
  assert.equal(tradeCivilianIC(adjustTradeDeal('A', 'B', 'STEEL', 0, game).state, 'A'), 0);
});
test('Basic food output is four times the prior production and is separate from military ration use', () => {
  const game = fixture();
  game.provinces.A.base.RATIONS = 12;
  game.resources.nations.A.militaryManpower = 2000;
  const row = calculateNationalResources('A', game).RATIONS;
  assert.equal(row.base, 12 * 1.2 * 4);
  assert.equal(row.militaryRations, 6);
  assert.equal(row.net, row.base - row.exports + row.imports - row.consumption);
});
test('Trade validates shared capacity, factory budget, unit multiples and transit permissions', () => {
  let game = fixture();
  assert.equal(adjustTradeDeal('A', 'B', 'STEEL', 7, game).ok, false);
  assert.equal(adjustTradeDeal('A', 'B', 'STEEL', 32, game).ok, false);
  game.construction.nations.A.buildingCounts.CIVILIAN_COMPLEX = 6;
  const deal = adjustTradeDeal('A', 'B', 'STEEL', 24, game);
  assert.ok(deal.ok);
  game = adopt(game, deal.state);
  assert.equal(adjustTradeDeal('C', 'B', 'STEEL', 8, game).ok, false);
  assert.equal(adjustTradeDeal('C', 'A', 'STEEL', 8, game).ok, false);
  game.resources.nations.C.transitAllies = ['B'];
  assert.equal(adjustTradeDeal('C', 'A', 'STEEL', 8, game).ok, true);
  game.resources.nations.A.atWarWith = ['B'];
  assert.equal(effectiveTradeDeals(game)[0].efficiency, 0);
});
test('Sea imports require ports and convoys, scale blockade losses and stop on depleted currency', () => {
  let game = fixture();
  game.landBorders = {};
  game = adopt(game, adjustTradeDeal('A', 'B', 'STEEL', 8, game).state);
  assert.equal(game.resources.deals[0].routeType, 'SEA');
  game.resources.nations.A.seaEfficiency = 0.25;
  assert.equal(calculateNationalResources('A', game).STEEL.imports, 2);
  game.resources.nations.A.convoys = 0;
  assert.equal(calculateNationalResources('A', game).STEEL.imports, 0);
  game.resources.nations.A.convoys = 20;
  game.construction.provinces.A.works.NAVAL_PORT = 0;
  assert.equal(calculateNationalResources('A', game).STEEL.imports, 0);
  game.construction.provinces.A.works.NAVAL_PORT = 1;
  game.resources.nations.A.treasury = 0;
  game.construction.nations.A.buildingCounts.CIVILIAN_COMPLEX = 0;
  assert.equal(calculateNationalResources('A', game).STEEL.imports, 0);
});
test('Resource ticks clamp stockpiles and expose oil/rations depletion without mutating inputs', () => {
  const game = fixture();
  game.resources.nations.A.consumption.OIL = 1000;
  game.resources.nations.A.consumption.RATIONS = 1000;
  const before = JSON.stringify(game),
    next = processResourceTick(game);
  assert.equal(next.state.nations.A.stockpile.OIL, 0);
  assert.equal(next.state.nations.A.stockpile.RATIONS, 0);
  assert.equal(next.depleted.length, 2);
  assert.equal(JSON.stringify(game), before);
});
test('Resource save restoration recomputes contract prices and sanitizes untrusted values', () => {
  const game = fixture(),
    saved = adjustTradeDeal('A', 'B', 'STEEL', 8, game).state;
  saved.deals[0].paidCivilianIC = 0;
  saved.deals[0].paidCurrencyPerDay = 0;
  saved.nations.A.treasury = 123.5;
  const restored = restoreResources(saved, fixture().resources);
  assert.equal(restored.nations.A.treasury, 123.5);
  assert.equal(restored.deals[0].paidCivilianIC, 2);
  assert.equal(restored.deals[0].paidCurrencyPerDay, 0.5);
  assert.deepEqual(restoreResources(null, game.resources), game.resources);
});
test('Initial ports cover every coastal nation but no landlocked province; rebuilding is immutable', () => {
  const game = fixture();
  const seeded = initializeResources(createConstructionState(), { ...context, resourceGeography: game });
  assert.equal(seeded.provinces.A.works.NAVAL_PORT, 1);
  assert.equal(seeded.provinces.B.works.NAVAL_PORT, 1);
  assert.equal(seeded.provinces.C?.works.NAVAL_PORT ?? 0, 0);
  assert.equal(formatGameDate(0), '1930 · 01 · 01 00:00:00');
  assert.equal(formatGameDate(48 + 1 / 3600), '1930 · 01 · 03 00:00:01');
});

test('Restoring an existing resource save preserves a deliberately demolished port', () => {
  const game = fixture();
  game.construction.provinces.A.works.NAVAL_PORT = 0;
  const restored = restoreConstruction(JSON.stringify(game.construction), {
    ...context,
    resourceGeography: { provinces: game.provinces, landBorders: game.landBorders },
  });
  assert.equal(restored.provinces.A.works.NAVAL_PORT, 0);
  assert.equal(restored.provinces.B.works.NAVAL_PORT, 1);
});

test('Convoy production uses a coastal shipyard pool separate from military factories', () => {
  const game = fixture();
  game.construction.provinces.A.factorySlots = [
    { id: 'yard', type: 'SHIPYARD', costIC: 180, completedAt: 0 },
    { id: 'arsenal', type: 'MILITARY_ARSENAL', costIC: 100, completedAt: 0 },
  ];
  let production = addProductionLine(emptyProduction(), 'A', 'CONVOY');
  production = addProductionLine(production, 'A', 'INFANTRY_EQ');
  for (const line of production.lines) {
    line.assignedFactories = 2;
    line.efficiency = 1;
  }
  production.lines[0].progressIC = 7.95;
  const plan = productionPlan('A', game, production);
  assert.deepEqual(
    plan.lines.map((x) => x.line.assignedFactories),
    [1, 1],
  );
  assert.equal(processProductionTick(game, production).convoys.A, 1);
  game.provinces.A.controllerId = 'B';
  assert.equal(productionPlan('A', game, production).lines[0].line.assignedFactories, 0);
});

test('Factory requests survive a save and fill in order as spare factories arrive', () => {
  const game = fixture();
  const start = addProductionLine(
    addProductionLine(emptyProduction(), 'A', 'ARTILLERY'),
    'A',
    'INFANTRY_EQ',
  );
  const [waiting, incumbent] = start.lines;
  incumbent.assignedFactories = 2;
  const requested = adjustLineFactories(start, 'A', waiting.id, 5, 0);
  const restored = restoreProduction(JSON.parse(JSON.stringify(requested)), new Set(['A']))!;
  const withCapacity = (count: number, production: typeof start) =>
    clampProductionFactories(
      { ...game, factoryPools: new Map([['A', Array(count).fill(1)]]) },
      production,
    );
  assert.deepEqual(
    withCapacity(2, restored).lines.map((line) => line.assignedFactories),
    [0, 2],
  );
  const partial = withCapacity(4, restored);
  assert.deepEqual(
    partial.lines.map((line) => line.assignedFactories),
    [2, 2],
  );
  assert.equal(partial.lines[0].requestedFactories, 5);
  const filled = withCapacity(7, partial);
  assert.equal(filled.lines[0].requestedFactories, undefined);
  assert.deepEqual(
    filled.lines.map((line) => line.assignedFactories),
    [5, 2],
  );
});

test('Fiscal crash freezes construction and bills wait for majority votes', () => {
  const game = fixture();
  let state = {
    ...game.construction,
    economy: { A: { ...initialEconomy('A'), inflation: 99.9, policies: ['DEFICIT_BONDS' as const] } },
  };
  const crashed = processEconomyTick(state, 'A');
  assert.equal(crashed.economy?.A.financialCrisis, true);
  assert.equal(crashed.economy?.A.inflation, 100);
  assert.ok(economyAllocation(crashed, context, 'A').frozen > 0);
  state.politics = { A: { ...initialPolitics('A'), coalition: [2] } };
  let voted = proposeBill(state, 'A', { category: 'trade', law: 'FREE_TRADE' });
  voted = parliamentAction(voted, 'A', 'lobby');
  voted = parliamentAction(voted, 'A', 'lobby');
  for (let i = 0; i < 27; i++) voted = processPoliticsTick(voted, 'A');
  assert.equal(voted.resources?.nations.A.law, 'LIMITED_EXPORTS');
  assert.equal(processPoliticsTick(voted, 'A').resources?.nations.A.law, 'FREE_TRADE');
});

test('Sea contracts reserve and release convoys and unfunded production stays paused', () => {
  let game = fixture();
  game.landBorders = {};
  const contract = adjustTradeDeal('A', 'B', 'STEEL', 16, game);
  assert.equal(contract.ok, true);
  game = adopt(game, contract.state);
  assert.deepEqual(convoyUsage(game, 'A'), { total: 20, used: 2, free: 18 });
  game = adopt(game, adjustTradeDeal('A', 'B', 'STEEL', 0, game).state);
  assert.deepEqual(convoyUsage(game, 'A'), { total: 20, used: 0, free: 20 });
  game.construction.provinces.A.factorySlots = [
    { id: 'factory', type: 'MILITARY_ARSENAL', costIC: 100, completedAt: 0 },
  ];
  game.construction.production = addProductionLine(emptyProduction(), 'A', 'INFANTRY_EQ');
  game.construction.production.lines[0].assignedFactories = 1;
  game.construction.production.lines[0].progressIC = 1;
  const initialEquipment = game.construction.production.equipmentStockpile;
  game.resources.nations.A.treasury = 0.0075;
  const paused = advanceResourceIndustry(game);
  assert.deepEqual(paused.production?.lines[0], game.construction.production.lines[0]);
  assert.deepEqual(paused.production?.equipmentStockpile, initialEquipment);
  game.resources.nations.A.treasury = 10;
  const next = advanceResourceIndustry(game);
  assert.ok((next.production?.lines[0].progressIC ?? 0) > 1);
  assert.equal(next.resources?.nations.A.feeTotals?.maintenance, 1 / 120);
});

test('Persistent arrears, food shortage and industrial risk create distinct one-time crisis choices', () => {
  const game = fixture();
  const province = game.construction.provinces.A;
  province.factorySlots = Array.from({ length: 5 }, (_, i) => ({
    id: String(i),
    type: 'CIVILIAN_COMPLEX',
    costIC: 160,
    completedAt: 0,
  }));
  game.resources.nations.A.consumption.RATIONS = 200;
  game.resources.nations.A.stockpile.RATIONS = 0;
  game.construction.nations.A.unemployment = 65;
  game.construction.politics = {
    A: { ...initialPolitics('A'), regional: { industrial: { popularity: [15, 35, 35, 15], risk: 64 } } },
  };
  const region = { id: 'industrial', ownerId: 'A', controllerId: 'A', provinceIds: ['A'] } as State;
  for (let tick = 1; tick <= 36; tick++) {
    game.construction = processEconomicCrises(
      { ...game, construction: { ...game.construction, tick } },
      'A',
      [region],
      true,
    );
    if (tick === 19) assert.equal(eventState(game.construction.politics!.A).history.length, 0);
  }
  const events = eventState(game.construction.politics!.A).history;
  assert.deepEqual(
    events.map((e) => [e.kind, e.created]),
    [
      ['food_crisis', 20],
      ['arrears', 28],
      ['strike', 28],
    ],
  );
  assert.equal(game.construction.economy!.A.workStoppage!.stateId, 'industrial');
  const rationed = resolveGovernmentEvent(game.construction, 'A', events[0].id, 'no');
  assert.equal(rationed.economy!.A.rationingUntil, 156);
  assert.equal(rationed.politics!.A.legitimacy, 70);
  const borrowed = resolveGovernmentEvent(rationed, 'A', events[1].id, 'yes');
  assert.equal(borrowed.resources!.nations.A.treasury, 1600);
  assert.equal(borrowed.economy!.A.inflation, 10);
});
test('Inflation increases fees and removing the last assigned factory stops all line upkeep', () => {
  const game = fixture();
  game.construction.economy = { A: initialEconomy('GER') };
  assert.equal(initialEconomy('USA').inflation, 78);
  assert.equal(initialEconomy('SOV').inflation, 0);
  const production = addProductionLine(emptyProduction(), 'A', 'INFANTRY_EQ');
  game.construction.production = production;
  assert.equal(maintenancePerDay(game.construction, 'A'), 0);
  production.lines[0].assignedFactories = 1;
  assert.ok(Math.abs(maintenancePerDay(game.construction, 'A') - 3.64 / 60) < 1e-8);
  const paid = chargeFee(game.construction, 'A', 'line', 1);
  assert.ok(Math.abs(paid!.resources!.nations.A.treasury - 990.9) < 1e-8);
  production.lines[0].assignedFactories = 0;
  assert.equal(maintenancePerDay(game.construction, 'A'), 0);
});

test('Food demand triples for population, troops and other ration use before rationing', () => {
  const game = fixture();
  game.population = { A: 4_000_000 };
  game.resources.nations.A.militaryManpower = 2000;
  game.resources.nations.A.consumption.RATIONS = 3;
  game.resources.nations.A.consumption.STEEL = 7;
  const ledger = calculateNationalResources('A', game);
  assert.equal(ledger.RATIONS.consumption, 45);
  assert.equal(ledger.RATIONS.militaryRations, 6);
  assert.equal(ledger.STEEL.consumption, 7);
  game.construction.economy = { A: { ...initialEconomy('A'), rationingUntil: 120 } };
  assert.ok(Math.abs(calculateNationalResources('A', game).RATIONS.consumption - 31.5) < 1e-8);
});

test('Inflation cuts every domestic resource and the real export capacity', () => {
  const game = fixture();
  const before = calculateNationalResources('A', game);
  game.construction.economy = { A: { ...initialEconomy('A'), inflation: 18 } };
  const after = calculateNationalResources('A', game);
  for (const key of ['STEEL', 'OIL', 'RARE_METALS', 'RATIONS'] as const) {
    assert.equal(after[key].base, before[key].base / 2);
    assert.equal(after[key].exports, before[key].exports / 2);
  }
});
test('Full unemployment triggers the weekly national strike and choice has persistent effects', () => {
  const game = fixture();
  game.construction.politics = { A: initialPolitics('A') };
  game.construction.economy = { A: initialEconomy('A') };
  game.construction.nations.A.unemployment = 100;
  game.construction.tick = 27;
  assert.equal(evaluateWeeklyEvents(game, 'A', []), game.construction);
  game.construction.tick = 28;
  const strike = evaluateWeeklyEvents(game, 'A', []);
  const history = eventState(strike.politics!.A).history;
  assert.equal(history[0].kind, 'general_strike');
  const settled = resolveGovernmentEvent(strike, 'A', history[0].id, 'yes');
  assert.equal(settled.economy!.A.weeklyModifiers?.[0].goods, 0.08);
  game.construction = { ...settled, tick: 56 };
  const followup = evaluateWeeklyEvents(game, 'A', []);
  assert.equal(
    eventState(followup.politics!.A).history.filter((event) => event.kind === 'general_strike').length,
    1,
  );
});
test('Imports end once the exporter is depleted and release capacity with a notice', () => {
  let game = fixture();
  game.landBorders = {};
  const trade = adjustTradeDeal('A', 'B', 'STEEL', 16, game);
  assert.equal(trade.ok, true);
  game = adopt(game, trade.state);
  game.resources.nations.A.seaEfficiency = 0;
  assert.equal(advanceResourceIndustry(game).resources?.deals.length, 1);
  game.resources.nations.B.stockpile.STEEL = 0;
  const stopped = advanceResourceIndustry(game);
  assert.equal(stopped.resources?.deals.length, 0);
  assert.equal(tradeCivilianIC(stopped.resources, 'A'), 0);
  const notices = eventState(stopped.politics!.A).history;
  assert.equal(notices.length, 1);
  assert.equal(notices[0].kind, 'import_stopped');
  assert.deepEqual(notices[0].crisis, { exporterId: 'B', resource: 'STEEL' });
  assert.equal(resolveGovernmentEvent(stopped, 'A', notices[0].id, 'yes'), stopped);
  const later = advanceResourceIndustry({
    ...game,
    construction: stopped,
    resources: stopped.resources!,
  });
  assert.equal(eventState(later.politics!.A).history.length, 1);
});
test('Direct subject trade delivers with no factories or treasury and stays free after restore', () => {
  const g = fixture();
  g.resources.nations = { JPN: { ...newResourceNation(), treasury: 0 }, KGG: newResourceNation() };
  g.construction.nations = {};
  g.landBorders = { JPN: ['KGG'], KGG: ['JPN'] };
  g.provinces = { B: { ...g.provinces.B, controllerId: 'KGG' } };
  const result = adjustTradeDeal('JPN', 'KGG', 'STEEL', 8, g);
  assert.ok(result.ok);
  const deal = result.state.deals[0];
  assert.equal(deal.paidCurrencyPerDay, 0);
  assert.equal(deal.paidCivilianIC, 0);
  const restored = restoreResources(result.state, g.resources);
  assert.equal(restored.deals[0].paidCurrencyPerDay, 0);
  assert.equal(restored.deals[0].paidCivilianIC, 0);
  assert.equal(effectiveTradeDeals(adopt(g, restored))[0].efficiency, 1);
});
