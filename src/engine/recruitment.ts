import { formationStats } from './formation-stats.ts';
import { techLevel } from './research.ts';
import { emptyArmy, recruit } from './army.ts';
import { landWeapons, type Formation, type TrainingJob } from '../types/formation.ts';
import { supports, corpsTypes } from '../types/army.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { EquipmentType } from '../types/production';
export const basicFormation = (): Formation => ({
  id: 0,
  name: '보병사단',
  type: 'infantry',
  line: [{ weapon: 'INFANTRY_EQ', level: 1 }],
  support: [],
});
export function saveFormation(s: ConstructionState, n: string, f: Formation) {
  if (
    !f.name.trim() ||
    !corpsTypes.includes(f.type) ||
    !f.line.length ||
    f.line.length > 10 ||
    f.line.some(
      (b) =>
        !landWeapons.includes(b.weapon) ||
        !Number.isInteger(b.level) ||
        b.level < 1 ||
        b.level > techLevel(s, n, b.weapon),
    ) ||
    f.support.length > 2 ||
    new Set(f.support).size !== f.support.length ||
    f.support.some((v) => !supports.includes(v))
  )
    return s;
  const army = structuredClone(s.army ?? emptyArmy());
  army.formations ??= {};
  const forms = (army.formations[n] ??= []);
  const found = forms.findIndex((x) => x.id === f.id);
  const copy = {
    ...structuredClone(f),
    name: f.name.trim().slice(0, 45),
    id: found < 0 ? army.next++ : f.id,
  };
  if (found < 0) forms.push(copy);
  else forms[found] = copy;
  army.formations[n] = forms;
  return { ...s, army };
}
export function enqueueTraining(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  rally: string,
  formation: Formation,
) {
  if ((s.army?.control[rally] ?? c.profiles.get(rally)?.ownerId) !== n) return s;
  const army = structuredClone(s.army ?? emptyArmy());
  (army.training ??= []).push({
    id: army.next++,
    nation: n,
    rally,
    formation: structuredClone(formation),
    equipped: false,
    progress: 0,
  });
  return { ...s, army };
}
export function equipmentNeeds(f: Formation) {
  const required = new Map<`${EquipmentType}:${number}`, number>();
  for (const { weapon, level } of f.line) {
    const key = `${weapon}:${level}` as const;
    required.set(
      key,
      (required.get(key) ?? 0) + (weapon === 'INFANTRY_EQ' ? 20 : weapon === 'ARTILLERY' ? 4 : 3),
    );
  }
  if (f.support.length) required.set('SUPPORT_EQ:1', f.support.length * 2);
  return required;
}
function equip(s: ConstructionState, c: ConstructionContext, job: TrainingJob) {
  const n = job.nation,
    production = s.production,
    nation = s.resources?.nations[n];
  if (!production || !nation) return false;
  const totals = production.equipmentStockpile[n] ?? {},
    variants = production.variantStockpile?.[n] ?? {};
  const men = formationStats(job.formation).men;
  const pool =
    Math.floor((c.resourceGeography?.population?.[n] ?? 0) * 0.015) +
    400 * (s.army?.corps.filter((u) => u.nation === n && !u.formation).length ?? 0);
  if ((nation.militaryManpower ?? 0) + men > pool) return false;
  const required = equipmentNeeds(job.formation);
  const updated = { ...totals },
    models = { ...variants };
  for (const [key, count] of required) {
    const [type, level] = key.split(':') as [EquipmentType, string];
    const recorded = Object.entries(variants).reduce(
      (sum, [k, v]) => sum + (k.startsWith(type + ':') ? (v ?? 0) : 0),
      0,
    );
    const available =
      (variants[key] ?? 0) + (level === '1' ? Math.max(0, (totals[type] ?? 0) - recorded) : 0);
    if (available < count || (updated[type] ?? 0) < count) return false;
    updated[type] = (updated[type] ?? 0) - count;
    models[key] = Math.max(0, (models[key] ?? 0) - count);
  }
  s.production = {
    ...production,
    equipmentStockpile: { ...production.equipmentStockpile, [n]: updated },
    variantStockpile: { ...production.variantStockpile, [n]: models },
  };
  s.resources = {
    ...s.resources!,
    nations: {
      ...s.resources!.nations,
      [n]: { ...nation, militaryManpower: (nation.militaryManpower ?? 0) + men },
    },
  };
  return true;
}
export function deployTraining(s: ConstructionState, c: ConstructionContext, n: string, id: number) {
  const j = s.army?.training?.find((j) => j.id === id && j.nation === n);
  if (!j || j.progress < 30) return s;
  const deployed = recruit(s, c, n, j.rally, j.formation.type, j.formation.support);
  if (deployed === s || !deployed.army) return s;
  const u = deployed.army.corps.at(-1)!;
  u.formation = structuredClone(j.formation);
  u.manpowerReserved = true;
  u.org = j.progress;
  u.modelKey = JSON.stringify([j.formation.type, j.formation.line, j.formation.support]);
  deployed.army.training = deployed.army.training!.filter((q) => q.id !== id);
  return deployed;
}
export function trainingTick(s: ConstructionState, c: ConstructionContext) {
  if (!s.army?.training?.length) return s;
  let next: ConstructionState = {
    ...s,
    army: { ...s.army, training: s.army.training.map((j) => ({ ...j })) },
  };
  for (const j of next.army!.training!) {
    if ((next.army!.control[j.rally] ?? c.profiles.get(j.rally)?.ownerId) !== j.nation) continue;
    if (!j.equipped) j.equipped = equip(next, c, j);
    if (j.equipped) j.progress = Math.min(100, j.progress + 2.5);
  }
  for (const j of next.army!.training!.filter((j) => j.progress === 100))
    next = deployTraining(next, c, j.nation, j.id);
  return next;
}
