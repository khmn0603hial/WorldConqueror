import type { ConstructionState, ConstructionContext } from '../types/construction';
import { reinforcementRate } from './supply.ts';
import { formationStats } from './formation-stats.ts';
import { basicFormation } from './recruitment.ts';
import { manpowerBalance } from './manpower.ts';
export function replenishPersonnel(s: ConstructionState, c: ConstructionContext) {
  const army = s.army,
    r = s.resources;
  if (!army || !r) return s;
  const nations = { ...r.nations };
  const bases = new Map<string, number>();
  let changed = false;
  const corps = army.corps.map((u) => {
    const current = u.personnel ?? 100,
      N = nations[u.nation];
    if (current >= 100 || !N) return u;
    if (!bases.has(u.nation)) {
      const { available, inService } = manpowerBalance(s, c, u.nation);
      bases.set(u.nation, available + inService);
    }
    const available = Math.max(0, bases.get(u.nation)! - (N.militaryManpower ?? 0));
    const total = formationStats(u.formation ?? { ...basicFormation(), support: u.support }).men;
    const amount = Math.floor(
      Math.min(
        available,
        (total * (100 - current)) / 100,
        Math.ceil(total * 0.025 * reinforcementRate(s, c, u)),
      ),
    );
    if (amount <= 0) return u;
    changed = true;
    nations[u.nation] = { ...N, militaryManpower: (N.militaryManpower ?? 0) + amount };
    return { ...u, personnel: Math.min(100, current + (100 * amount) / total) };
  });
  return changed ? { ...s, army: { ...army, corps }, resources: { ...r, nations } } : s;
}
