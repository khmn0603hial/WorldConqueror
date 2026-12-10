import { restoreGermanFocus } from '../german-focus.ts';
import { restoreFocusCores } from '../focus-territory.ts';
import { focusById } from '../../data/german-focuses.ts';
import { normalizeArmyFormationTypes } from '../formation-stats.ts';
import { validRailPaths } from '../railway.ts';
import { addMechanizedPresets, registerStartingFormations } from '../recruitment.ts';
import { corpsTypes } from '../../types/army.ts';
import { getScienceModifiers } from '../science-tech.ts';
import { restoreResearch } from '../research.ts';
import { restoreGovernment } from '../government-save.ts';
import { restoreSettledOccupations } from '../peace.ts';
import { restoreProduction } from '../production-save.ts';
import { initializeResources } from '../resource-setup.ts';
import { restoreResources } from '../resource-persistence.ts';
import { migrateProvinceAliases } from './map-migration.ts';
import type {
  ConstructionContext,
  ConstructionState,
  ProvinceConstruction,
  SlotBuildingType,
} from '../../types/construction.ts';
import { BUILDING_CATALOG, EMPTY_COUNTS } from '../../data/buildings.ts';
import { createConstructionState, nationState } from './state.ts';
import { buildingLimit, getMaxAllowedSlots } from './rules.ts';

const finite = (n: unknown, low: number, high: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
const integer = (n: unknown, low: number, high: number): n is number =>
  finite(n, low, high) && Number.isInteger(n);
const factorySerial = /^factory-job-(\d+)$/;
const factoryIdentity = (id: unknown): id is string =>
  typeof id === 'string' &&
  (factorySerial.test(id) || (id.startsWith('focus-') && focusById.has(id.slice(6))));

/** Reject incompatible saves; recompute cached totals instead of trusting saved aggregates. */
export function restoreConstruction(raw: string, context: ConstructionContext): ConstructionState {
  if (raw.length > 4_800_000) throw new Error('건설 저장 데이터가 너무 큽니다.');
  const data = migrateProvinceAliases(JSON.parse(raw) as ConstructionState, context);
  if (
    data.version !== 1 ||
    !integer(data.tick, 0, 10_000_000) ||
    !integer(data.nextId, 1, 1_000_000_000) ||
    !Array.isArray(data.queue) ||
    data.queue.length > 2000 ||
    !Array.isArray(data.events) ||
    !data.provinces ||
    !data.nations
  ) {
    throw new Error('건설 저장 형식이 올바르지 않습니다.');
  }
  const state: ConstructionState = {
    ...createConstructionState(),
    tick: data.tick,
    nextId: data.nextId,
    ...(finite(data.worldTension, 0, 100) ? { worldTension: data.worldTension } : {}),
    ...(data.germanFocus ? { germanFocus: restoreGermanFocus(data.germanFocus, data.tick) } : {}),
  };
  if (data.industrialSetupVersion === 1 || data.industrialSetupVersion === 2)
    state.industrialSetupVersion = data.industrialSetupVersion;
  if (data.factoryEconomyVersion === 1) state.factoryEconomyVersion = 1;
  if (data.portSetupVersion === 1) state.portSetupVersion = 1;
  if (data.europeSupplyVersion === 1) state.europeSupplyVersion = 1;
  const nations = new Set([...context.profiles.values()].map((p) => p.ownerId));
  if (
    data.army &&
    Array.isArray(data.army.corps) &&
    data.army.control &&
    Array.isArray(data.army.mobilized) &&
    Number.isSafeInteger(data.army.next) &&
    data.army.corps.every(
      (u) =>
        u &&
        context.profiles.has(u.location) &&
        (!u.target || context.profiles.has(u.target)) &&
        corpsTypes.includes(u.type) &&
        Array.isArray(u.support) &&
        u.commander &&
        Number.isFinite(u.strength) &&
        Number.isFinite(u.org),
    )
  )
    state.army = normalizeArmyFormationTypes(
      addMechanizedPresets(registerStartingFormations(data.army)),
    );
  if (data.supply?.rails && Array.isArray(data.supply.jobs) && data.supply.deliveries)
    state.supply = data.supply;
  if (state.army) state.army = restoreFocusCores(state, context).army;
  for (const owner of Object.values(state.army?.annexed ?? {})) nations.add(owner);
  const research = restoreResearch(data.research, nations, state.tick);
  if (research) state.research = research;
  for (const [id, nation] of Object.entries(data.nations)) {
    if (
      !nations.has(id) ||
      !finite(nation.creditIC, 0, 1e9) ||
      !finite(nation.steel, 0, 1e9) ||
      !finite(nation.unemployment, 0, 100)
    )
      throw new Error('잘못된 국가 건설 저장값');
    state.nations[id] = {
      creditIC: nation.creditIC,
      steel: nation.steel,
      unemployment: nation.unemployment,
      buildingCounts: EMPTY_COUNTS(),
    };
  }
  const factoryIds = new Set<string>();
  for (const [id, saved] of Object.entries(data.provinces)) {
    const profile = context.profiles.get(id);
    if (
      !profile ||
      saved.id !== id ||
      !integer(saved.infrastructure, 1, 5) ||
      !Array.isArray(saved.factorySlots) ||
      !Array.isArray(saved.deposits) ||
      !saved.deposits.every((d) => typeof d === 'string') ||
      !finite(saved.unrestRisk, 0, 1)
    )
      throw new Error('잘못된 프로빈스 건설 저장값');
    const owner = state.army?.annexed?.[id] ?? profile.ownerId;
    const bonus = getScienceModifiers(state, owner).maxSlotsBonus;
    const province: ProvinceConstruction = { ...saved, factorySlots: [], works: { ...saved.works } };
    if (saved.factorySlots.length > getMaxAllowedSlots(province, profile.urbanTier, bonus))
      throw new Error('저장 슬롯 한도 초과');
    for (const key of [
      'FORTIFICATIONS',
      'FLAK_BATTERY',
      'AIRBASE',
      'RADAR_TOWER',
      'NAVAL_PORT',
    ] as const) {
      if (!integer(province.works[key], 0, BUILDING_CATALOG[key].maxLevel))
        throw new Error('잘못된 시설 레벨');
    }
    for (const factory of saved.factorySlots) {
      const definition = BUILDING_CATALOG[factory.type];
      if (
        !definition?.isSlotBuilding ||
        !factoryIdentity(factory.id) ||
        factoryIds.has(factory.id) ||
        !finite(factory.costIC, 1, 1e6) ||
        !integer(factory.completedAt, 0, data.tick)
      )
        throw new Error('잘못된 공장 저장값');
      if (
        province.factorySlots.filter((f) => f.type === factory.type).length >=
        buildingLimit(factory.type, profile.urbanTier, bonus)
      )
        throw new Error('건물 수 제한 초과');
      factoryIds.add(factory.id);
      province.factorySlots.push({ ...factory });
      const nation = state.nations[owner] ?? nationState(state, owner);
      nation.buildingCounts[factory.type as SlotBuildingType]++;
      state.nations[owner] = nation;
      const serial = factorySerial.exec(factory.id);
      if (serial) state.nextId = Math.max(state.nextId, Number(serial[1]) + 1);
    }
    state.provinces[id] = province;
  }
  const jobs = new Set<string>();
  for (const job of data.queue) {
    if (
      typeof job?.provinceId === 'string' &&
      job.provinceId.startsWith('JPN-state-0237-') &&
      job.nationId === 'JPN' &&
      context.profiles.get(job.provinceId)?.ownerId === 'SOV'
    )
      continue;
    if (
      (job.factoryLimit !== undefined && !integer(job.factoryLimit, 0, 15)) ||
      (job.operation !== undefined && !['build', 'demolish', 'rail'].includes(job.operation)) ||
      (job.operation === 'demolish' &&
        (typeof job.targetId !== 'string' ||
          !(factoryIdentity(job.targetId) || job.targetId === job.buildingType))) ||
      !/^job-\d+$/.test(job.id) ||
      jobs.has(job.id) ||
      factoryIds.has(`factory-${job.id}`) ||
      !context.profiles.has(job.provinceId) ||
      !nations.has(job.nationId) ||
      (job.operation === 'rail' && !validRailPaths(context, job.railPaths)) ||
      !BUILDING_CATALOG[job.buildingType] ||
      !finite(job.totalCostIC, 1, 1e6) ||
      !finite(job.investedIC, 0, job.totalCostIC)
    )
      throw new Error(`잘못된 대기열 저장값 (${job?.id ?? 'ID 없음'})`);
    jobs.add(job.id);
    if (job.operation !== 'rail' && job.buildingType !== 'SUPPLY_DEPOT') {
      const annexed = state.army?.annexed?.[job.provinceId];
      if (annexed && annexed !== job.nationId) continue;
      if ((annexed ?? context.profiles.get(job.provinceId)?.ownerId) !== job.nationId)
        throw new Error(`잘못된 대기열 소유국 (${job.id})`);
    }
    state.queue.push({ ...job });
    state.nextId = Math.max(state.nextId, Number(job.id.slice(4)) + 1);
  }
  state.events = data.events
    .slice(-60)
    .filter(
      (e) =>
        integer(e.id, 1, 1e9) &&
        integer(e.tick, 0, data.tick) &&
        nations.has(e.nationId) &&
        context.profiles.has(e.provinceId) &&
        typeof e.text === 'string' &&
        ['COMPLETE', 'DEMOLITION', 'DAMAGE', 'CANCEL'].includes(e.type),
    )
    .map((e) => ({ ...e, text: e.text.slice(0, 400) }));
  for (const event of state.events) state.nextId = Math.max(state.nextId, event.id + 1);
  if (data.production) state.production = restoreProduction(data.production, nations);
  restoreGovernment(data, state, nations, context.politicalStates);
  if (!context.resourceGeography) return restoreSettledOccupations(state, context);
  const initialized = initializeResources(
    {
      ...state,
      resources: data.resources?.farmsInitialized
        ? { version: 1, nextId: 1, nations: {}, deals: [], farmsInitialized: true }
        : undefined,
    },
    context,
    !data.resources,
  );
  if (initialized.resources)
    initialized.resources = restoreResources(data.resources, initialized.resources, initialized.army);
  return restoreSettledOccupations(initialized, context);
}
