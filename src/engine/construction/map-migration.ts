import { getScienceModifiers } from '../science-tech.ts';
import type {
  ConstructionContext,
  ConstructionState,
  ProvinceConstruction,
} from '../../types/construction.ts';
import { provinceState, createConstructionState } from './state.ts';
import { getMaxAllowedSlots } from './rules.ts';
import { BUILDING_CATALOG } from '../../data/buildings.ts';
/** Preserve factories/jobs when a reviewed river-safe map merge retires province IDs. */
export function migrateProvinceAliases(data: ConstructionState, context: ConstructionContext) {
  const aliases = context.provinceAliases;
  if (!aliases || !data.provinces || !Array.isArray(data.queue)) return data;
  const resolve = (id: string) => aliases[id] ?? id;
  const provinces: Record<string, ProvinceConstruction> = {};
  for (const [id, record] of Object.entries(data.provinces)) {
    const target = resolve(id),
      prior = provinces[target];
    if (!prior) provinces[target] = { ...record, id: target };
    else {
      provinces[target] = {
        ...prior,
        infrastructure: Math.max(prior.infrastructure, record.infrastructure),
        factorySlots: [...prior.factorySlots, ...record.factorySlots],
        deposits: [...new Set([...prior.deposits, ...record.deposits])],
        unrestRisk: Math.max(prior.unrestRisk, record.unrestRisk),
        works: { ...prior.works },
      };
      for (const key of Object.keys(prior.works) as (keyof typeof prior.works)[])
        provinces[target].works[key] = Math.max(prior.works[key], record.works[key]);
    }
  }
  for (const [id, province] of Object.entries(provinces)) {
    const profile = context.profiles.get(id);
    if (!profile || !Array.isArray(province.factorySlots) || !Number.isInteger(province.infrastructure))
      continue;
    const bonus = getScienceModifiers(data, profile.ownerId).maxSlotsBonus;
    const cap = getMaxAllowedSlots({ ...province, infrastructure: 5 }, profile.urbanTier, bonus);
    while (
      province.infrastructure < 5 &&
      province.factorySlots.length > getMaxAllowedSlots(province, profile.urbanTier, bonus)
    )
      province.infrastructure++;
    const retained: typeof province.factorySlots = [];
    const overflow: typeof province.factorySlots = [];
    for (const factory of province.factorySlots) {
      const definition = BUILDING_CATALOG[factory.type];
      if (
        retained.length >= cap ||
        (definition && retained.filter((f) => f.type === factory.type).length >= definition.maxLevel)
      )
        overflow.push(factory);
      else retained.push(factory);
    }
    province.factorySlots = retained;
    if (!overflow.length) continue;
    const seen = new Set([id]),
      near = [id];
    for (let i = 0; i < near.length; i++) {
      for (const neighbor of context.profiles.get(near[i])?.neighborIds ?? []) {
        if (!seen.has(neighbor) && context.profiles.get(neighbor)?.ownerId === profile.ownerId) {
          seen.add(neighbor);
          near.push(neighbor);
        }
      }
    }
    const candidates = [
      ...near.slice(1),
      ...[...context.profiles.values()]
        .filter((p) => p.ownerId === profile.ownerId && !seen.has(p.id))
        .map((p) => p.id),
    ];
    for (const factory of overflow) {
      let placed = false;
      for (const target of candidates) {
        const destProfile = context.profiles.get(target);
        if (target === id || destProfile?.ownerId !== profile.ownerId) continue;
        const dest = provinces[target] ?? provinceState(createConstructionState(), context, target);
        const maximum = getMaxAllowedSlots({ ...dest, infrastructure: 5 }, destProfile.urbanTier, bonus);
        const definition = BUILDING_CATALOG[factory.type];
        if (
          !definition ||
          dest.factorySlots.length >= maximum ||
          dest.factorySlots.filter((f) => f.type === factory.type).length >= definition.maxLevel
        )
          continue;
        while (
          dest.infrastructure < 5 &&
          dest.factorySlots.length + 1 > getMaxAllowedSlots(dest, destProfile.urbanTier, bonus)
        )
          dest.infrastructure++;
        dest.factorySlots = [...dest.factorySlots, factory];
        provinces[target] = dest;
        placed = true;
        break;
      }
      if (!placed) throw new Error('통합된 프로빈스의 공장을 보존할 공간이 없습니다.');
    }
  }
  const locations = new Map(
    Object.values(provinces).flatMap((p) => p.factorySlots.map((f) => [f.id, p.id] as const)),
  );
  return {
    ...data,
    provinces,
    queue: data.queue.map((j) => ({
      ...j,
      provinceId:
        j.operation === 'demolish' && j.targetId
          ? (locations.get(j.targetId) ?? resolve(j.provinceId))
          : resolve(j.provinceId),
    })),
    events: Array.isArray(data.events)
      ? data.events.map((e) => ({ ...e, provinceId: resolve(e.provinceId) }))
      : data.events,
  };
}
