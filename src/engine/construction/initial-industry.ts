import { BUILDING_CATALOG } from '../../data/buildings.ts';
import type {
  ConstructionContext,
  ConstructionState,
  ProvinceProfile,
  SlotBuildingType,
} from '../../types/construction.ts';
import { nationState, provinceState } from './state.ts';
import { getMaxAllowedSlots } from './rules.ts';

export function industrialProfiles(context: ConstructionContext, nation: string) {
  const all = [...context.profiles.values()].filter((p) => p.ownerId === nation);
  const weighted = all.filter((p) => (p.industryWeight ?? 0) > 0);
  const ranked = (weighted.length ? weighted : all).sort(
    (a, b) =>
      (b.industryWeight ?? 0) - (a.industryWeight ?? 0) ||
      Number(b.urbanTier === 'METROPOLIS') - Number(a.urbanTier === 'METROPOLIS'),
  );
  const weight = (p: ProvinceProfile) => (weighted.length ? (p.industryWeight ?? 1) : 1);
  const rounds = Math.max(1, ...ranked.map(weight));
  return Array.from({ length: rounds }, (_, i) => ranked.filter((p) => weight(p) > i)).flat();
}

export function seedFactories(
  state: ConstructionState,
  context: ConstructionContext,
  nation: string,
  type: SlotBuildingType,
  amount: number,
  profiles: ProvinceProfile[],
  improveInfrastructure = false,
) {
  const next = { ...state, provinces: { ...state.provinces }, nations: { ...state.nations } };
  let remaining = amount;
  for (let round = 0; remaining > 0 && round < 10; round++) {
    for (const profile of profiles) {
      if (!remaining) break;
      let province = provinceState(next, context, profile.id);
      const reserved = next.queue.filter(
        (j) =>
          j.provinceId === profile.id &&
          j.operation !== 'demolish' &&
          BUILDING_CATALOG[j.buildingType].isSlotBuilding,
      ).length;
      const required = province.factorySlots.length + reserved + 1;
      if (improveInfrastructure && required > getMaxAllowedSlots(province, profile.urbanTier)) {
        while (province.infrastructure < 5 && required > getMaxAllowedSlots(province, profile.urbanTier))
          province = { ...province, infrastructure: province.infrastructure + 1 };
      }
      if (
        required > getMaxAllowedSlots(province, profile.urbanTier) ||
        province.factorySlots.filter((f) => f.type === type).length >= BUILDING_CATALOG[type].maxLevel
      )
        continue;
      next.provinces[profile.id] = {
        ...province,
        factorySlots: [
          ...province.factorySlots,
          {
            id: `factory-job-${next.nextId++}`,
            type,
            costIC: BUILDING_CATALOG[type].costIC,
            completedAt: next.tick,
          },
        ],
      };
      const owner = nationState(next, nation);
      next.nations[nation] = {
        ...owner,
        buildingCounts: { ...owner.buildingCounts, [type]: owner.buildingCounts[type] + 1 },
      };
      remaining--;
    }
  }
  return next;
}

export function ensureScenarioIndustry(
  state: ConstructionState,
  context: ConstructionContext,
  targets: Record<string, number>,
) {
  if (state.industrialSetupVersion === 1) return state;
  let next = state;
  for (const [nation, target] of Object.entries(targets)) {
    const profiles = industrialProfiles(context, nation);
    // Relocate only pre-simulation civilian seeds; completed player projects and pending jobs stay intact.
    if (profiles.some((p) => (p.industryWeight ?? 0) > 0)) {
      const outside = [...context.profiles.values()].some(
        (p) =>
          p.ownerId === nation &&
          !p.industryWeight &&
          next.provinces[p.id]?.factorySlots.some(
            (f) => f.type === 'CIVILIAN_COMPLEX' && f.completedAt === 0,
          ),
      );
      if (outside) {
        next = { ...next, provinces: { ...next.provinces }, nations: { ...next.nations } };
        let moved = 0;
        for (const p of context.profiles.values()) {
          if (p.ownerId !== nation || !next.provinces[p.id]) continue;
          const province = next.provinces[p.id];
          const retained = province.factorySlots.filter(
            (f) =>
              f.type !== 'CIVILIAN_COMPLEX' ||
              f.completedAt !== 0 ||
              next.queue.some((j) => j.targetId === f.id),
          );
          moved += province.factorySlots.length - retained.length;
          next.provinces[p.id] = { ...province, factorySlots: retained };
        }
        const owner = nationState(next, nation);
        next.nations[nation] = {
          ...owner,
          buildingCounts: {
            ...owner.buildingCounts,
            CIVILIAN_COMPLEX: owner.buildingCounts.CIVILIAN_COMPLEX - moved,
          },
        };
        next = seedFactories(next, context, nation, 'CIVILIAN_COMPLEX', moved, profiles, true);
      }
    }
    const civilian = nationState(next, nation).buildingCounts.CIVILIAN_COMPLEX;
    next = seedFactories(
      next,
      context,
      nation,
      'CIVILIAN_COMPLEX',
      Math.max(0, Math.max(5, target) - civilian),
      profiles,
      true,
    );
    if (profiles.some((p) => (p.industryWeight ?? 0) > 0)) {
      const military = nationState(next, nation).buildingCounts.MILITARY_ARSENAL;
      next = seedFactories(
        next,
        context,
        nation,
        'MILITARY_ARSENAL',
        Math.max(0, 8 - military),
        profiles,
        true,
      );
    }
  }
  return { ...next, industrialSetupVersion: 1 as const };
}
