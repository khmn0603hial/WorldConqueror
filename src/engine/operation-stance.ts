import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Corps, OperationStance } from '../types/army';
import { formationStats } from './formation-stats.ts';
import { unitSupply } from './supply.ts';
import { isSupplyHub } from './railway.ts';

export const operationStances = {
  aggressive: '공격적',
  active: '적극적',
  cautious: '소극적',
} satisfies Record<OperationStance, string>;

export function operationTarget(
  s: ConstructionState,
  c: ConstructionContext,
  unit: Corps,
  opponent: string,
  stance: OperationStance | undefined,
  objectives: string[],
  preferred: string | undefined,
  defenders: ReadonlyMap<string, Corps[]>,
  staging: string,
) {
  if (!stance) return preferred;
  const adjacent = (c.profiles.get(unit.location)?.neighborIds ?? []).filter(
    (id) => (s.army?.control[id] ?? s.army?.annexed?.[id] ?? c.profiles.get(id)?.ownerId) === opponent,
  );
  if (stance === 'aggressive')
    return adjacent.find((id) => id === preferred) ?? adjacent[0] ?? preferred ?? staging;
  if (!adjacent.length) return staging;
  const supply = unitSupply(s, c, unit);
  if (supply < (stance === 'cautious' ? 65 : 35)) return;
  const stats = (u: Corps) => (u.formation ? formationStats(u.formation) : undefined);
  const readiness = (u: Corps) => Math.max(0, u.org / 100) * Math.max(0, u.strength / 100);
  const own = ((stats(unit)?.soft ?? 12) * readiness(unit) * supply) / 100;
  return adjacent
    .map((id) => {
      const province = c.profiles.get(id)!;
      const enemy = (defenders.get(id) ?? [])
        .filter((u) => u.nation === opponent)
        .reduce(
          (sum, u) => sum + ((stats(u)?.defense ?? 12) * readiness(u) * unitSupply(s, c, u)) / 100,
          0,
        );
      const ratio = own / Math.max(1, enemy);
      const secure = enemy === 0 || ratio >= (stance === 'cautious' ? 1.65 : 0.9);
      const hub = isSupplyHub(s, province);
      return {
        id,
        secure,
        score:
          Number(hub) * 45 +
          Number(id === preferred) * 12 +
          Number(objectives.includes(id)) * 7 +
          Math.min(ratio, 4) * 3,
      };
    })
    .filter((entry) => entry.secure)
    .sort((a, b) => b.score - a.score)[0]?.id;
}
