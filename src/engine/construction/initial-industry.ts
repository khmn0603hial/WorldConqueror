import { STARTING_INDUSTRY } from '../../data/nation-industry.ts';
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
  const owned = [...context.profiles.values()].filter((p) => p.ownerId === nation);
  const homeland = owned.filter((p) => p.homeland !== false);
  const all = homeland.length ? homeland : owned;
  const weighted = all.filter((p) => (p.industryWeight ?? 0) > 0);
  const ranked = (weighted.length ? weighted : all).sort(
    (a, b) =>
      (b.industryWeight ?? 0) - (a.industryWeight ?? 0) ||
      Number(b.urbanTier === 'METROPOLIS') - Number(a.urbanTier === 'METROPOLIS') ||
      Number(b.urbanTier === 'TOWN') - Number(a.urbanTier === 'TOWN'),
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
            origin: 'scenario',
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
  if (state.industrialSetupVersion === 2) return state;
  let next: ConstructionState = {
    ...state,
    factoryEconomyVersion: 1,
    provinces: { ...state.provinces },
    nations: { ...state.nations },
  };
  const protectedTargets = new Set(
    state.queue.filter((j) => j.operation === 'demolish').map((j) => j.targetId),
  );
  for (const profile of context.profiles.values()) {
    const province = next.provinces[profile.id];
    if (province) {
      const retained = province.factorySlots.filter(
        (f) =>
          !(
            (f.origin === 'scenario' || f.completedAt === 0) &&
            ['CIVILIAN_COMPLEX', 'MILITARY_ARSENAL'].includes(f.type) &&
            !protectedTargets.has(f.id)
          ),
      );
      const owner = nationState(next, profile.ownerId),
        counts = { ...owner.buildingCounts };
      for (const f of province.factorySlots) if (!retained.includes(f)) counts[f.type]--;
      next.nations[profile.ownerId] = { ...owner, buildingCounts: counts };
      next.provinces[profile.id] = { ...province, factorySlots: retained };
    }
    if (profile.initialInfrastructure)
      next.provinces[profile.id] = {
        ...provinceState(next, context, profile.id),
        infrastructure: profile.initialInfrastructure,
      };
  }
  for (const [nation, civilian] of Object.entries(targets)) {
    const profiles = industrialProfiles(context, nation);
    for (const [type, target] of [
      ['CIVILIAN_COMPLEX', civilian],
      ['MILITARY_ARSENAL', STARTING_INDUSTRY[nation]?.military ?? 0],
    ] as const) {
      const protectedCount = [...context.profiles.values()]
        .filter((p) => p.ownerId === nation)
        .reduce(
          (sum, p) =>
            sum +
            (next.provinces[p.id]?.factorySlots.filter(
              (f) =>
                f.type === type &&
                protectedTargets.has(f.id) &&
                (f.origin === 'scenario' || f.completedAt === 0),
            ).length ?? 0),
          0,
        );
      next = seedFactories(
        next,
        context,
        nation,
        type,
        Math.max(0, target - protectedCount),
        profiles,
        true,
      );
    }
  }
  return { ...next, industrialSetupVersion: 2 as const };
}
