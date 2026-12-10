import { formationStats, formationType } from './formation-stats.ts';
import { techLevel } from './research.ts';
import { emptyArmy, recruit } from './army.ts';
import { landWeapons, type Formation, type LandWeapon, type TrainingJob } from '../types/formation.ts';
import { supports, corpsTypes, type Army } from '../types/army.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { manpowerBalance } from './manpower.ts';
import { equipmentLedger } from './equipment-ledger.ts';
import { updateDeployedFormation } from './formation-update.ts';
import type { EquipmentType } from '../types/production';
export const basicFormation = (): Formation => ({
  id: 0,
  name: '보병사단',
  type: 'infantry',
  line: [{ weapon: 'INFANTRY_EQ', level: 1 }],
  support: [],
});
export function registerStartingFormations(army: Army): Army {
  if (!army.corps.some((unit) => unit.formation?.id === 0 && unit.manpowerReserved)) return army;
  const catalog = { ...army.formations };
  const changed = new Map<string, Formation[]>();
  let next = army.next;
  const corps = army.corps.map((unit) => {
    const source = unit.formation;
    if (!source || source.id !== 0 || !unit.manpowerReserved) return unit;
    const forms = changed.get(unit.nation) ?? [...(catalog[unit.nation] ?? [])];
    let entry = forms.find(
      (form) =>
        form.name === source.name &&
        form.type === source.type &&
        form.line.length === source.line.length &&
        form.line.every(
          (b, i) => b.weapon === source.line[i].weapon && b.level === source.line[i].level,
        ) &&
        form.support.join() === source.support.join(),
    );
    if (!entry) {
      entry = { ...source, id: next++ };
      forms.push(entry);
    }
    changed.set(unit.nation, forms);
    catalog[unit.nation] = forms;
    return { ...unit, formation: { ...source, id: entry.id } };
  });
  return { ...army, next, corps, formations: catalog };
}
export function addMechanizedPresets(army: Army): Army {
  if (army.mechanizedPreset) return army;
  const formations = { ...army.formations };
  let next = army.next;
  for (const nation of new Set(army.corps.map((unit) => unit.nation))) {
    const list = formations[nation] ?? [];
    if (list.some((form) => form.type === 'mechanized')) continue;
    const line = [
      ...Array.from({ length: 3 }, () => ({ weapon: 'INFANTRY_EQ' as const, level: 1 })),
      ...Array.from({ length: 3 }, () => ({ weapon: 'ARMOR' as const, level: 1 })),
    ];
    formations[nation] = [
      ...list,
      { id: next++, name: '기계화사단', type: 'mechanized', line, support: [] },
    ];
  }
  return { ...army, formations, next, mechanizedPreset: true };
}

export function motorizationUnlocked(s: ConstructionState, n: string, weapon: LandWeapon) {
  const branch =
    weapon === 'INFANTRY_EQ' ? 'MOTOR_INFANTRY' : weapon === 'ARTILLERY' ? 'MOTOR_ARTILLERY' : '';
  return !!branch && !!s.research?.[n]?.completed.includes('science:' + branch + ':1');
}

export function saveFormation(s: ConstructionState, n: string, f: Formation) {
  const type = formationType(f.type, f.line);
  if (
    !f.name.trim() ||
    !corpsTypes.includes(f.type) ||
    !f.line.length ||
    f.line.length > 10 ||
    f.line.some(
      (b) =>
        !landWeapons.includes(b.weapon) ||
        (b.motorized && !motorizationUnlocked(s, n, b.weapon) && f.type !== 'mechanized') ||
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
  if (f.id && found < 0) return s;
  const used = new Set(forms.map((form) => form.id));
  while (found < 0 && used.has(army.next)) army.next++;
  const copy = {
    ...structuredClone(f),
    type,
    name: f.name.trim().slice(0, 45),
    id: found < 0 ? army.next++ : f.id,
  };
  if (found < 0) forms.push(copy);
  else forms[found] = copy;
  army.formations[n] = forms;
  const next = { ...s, army };
  return found < 0 ? next : updateDeployedFormation(next, n, copy);
}
export function formationInUse(s: ConstructionState, n: string, id: number) {
  return (
    (s.army?.corps.some((u) => u.nation === n && u.formation?.id === id) ||
      s.army?.training?.some((job) => job.nation === n && job.formation.id === id)) ??
    false
  );
}

export function deleteFormation(s: ConstructionState, n: string, id: number) {
  const army = s.army;
  const current = army?.formations?.[n];
  if (!army || !current?.some((f) => f.id === id) || formationInUse(s, n, id)) return s;
  const formations = { ...army.formations, [n]: current.filter((f) => f.id !== id) };
  return { ...s, army: { ...army, formations } };
}
export function enqueueTraining(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  rally: string,
  formation: Formation,
) {
  if (!canDeployInCore(s, c, n, rally)) return s;
  const army = structuredClone(s.army ?? emptyArmy());
  (army.training ??= []).push({
    id: army.next++,
    nation: n,
    rally,
    formation: { ...structuredClone(formation), type: formationType(formation.type, formation.line) },
    equipped: false,
    progress: 0,
  });
  return { ...s, army };
}
export function canDeployInCore(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  id: string,
) {
  const province = c.profiles.get(id);
  if (!province || (s.army?.control[id] ?? province.ownerId) !== nation) return false;
  return (
    s.army?.focusCores?.[id] === nation ||
    (province.coreCountryIds?.includes(nation) ??
      (province.ownerId === nation && province.homeland === true))
  );
}
export function repeatTraining(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  id: number,
) {
  const army = s.army;
  const at = army?.training?.findIndex((job) => job.id === id && job.nation === nation) ?? -1;
  if (!army?.training || at < 0) return s;
  const { rally, formation } = army.training[at];
  if (!canDeployInCore(s, c, nation, rally)) return s;
  const training = [...army.training];
  training.splice(at + 1, 0, {
    id: army.next,
    nation,
    rally,
    formation: structuredClone(formation),
    equipped: false,
    progress: 0,
  });
  return { ...s, army: { ...army, training, next: army.next + 1 } };
}
export function equipmentNeeds(f: Formation) {
  const required = new Map<`${EquipmentType}:${number}`, number>();
  for (const { weapon, level } of f.line) {
    const key = `${weapon}:${level}` as const;
    required.set(
      key,
      (required.get(key) ?? 0) +
        (weapon === 'INFANTRY_EQ' ? 20 : weapon === 'ARTILLERY' ? 4 : weapon === 'ARMOR' ? 100 : 3),
    );
  }
  const transport = f.line.filter((b) => b.motorized).length * 10;
  if (f.support.length || transport) required.set('SUPPORT_EQ:1', f.support.length * 2 + transport);
  return required;
}
function equip(s: ConstructionState, c: ConstructionContext, job: TrainingJob) {
  const n = job.nation,
    production = s.production,
    nation = s.resources?.nations[n];
  if (!production || !nation) return false;
  const men = formationStats(job.formation).men;
  if (men > manpowerBalance(s, c, n).available) return false;
  const stock = equipmentLedger(production, n);
  for (const [key, count] of equipmentNeeds(job.formation)) if (!stock.take(key, count)) return false;
  s.production = stock.result();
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
  if (!j || j.progress < 30 || !canDeployInCore(s, c, n, j.rally)) return s;
  const type = formationType(j.formation.type, j.formation.line);
  const deployed = recruit(s, c, n, j.rally, type, j.formation.support);
  if (deployed === s || !deployed.army) return s;
  const u = deployed.army.corps.at(-1)!;
  u.formation = { ...structuredClone(j.formation), type };
  u.manpowerReserved = true;
  u.org = j.progress;
  u.modelKey = JSON.stringify([type, j.formation.line, j.formation.support]);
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
    if (!canDeployInCore(next, c, j.nation, j.rally)) continue;
    if (!j.equipped) j.equipped = equip(next, c, j);
    if (j.equipped) j.progress = Math.min(100, j.progress + 2.5);
  }
  for (const j of next.army!.training!.filter((j) => j.progress === 100))
    next = deployTraining(next, c, j.nation, j.id);
  return next;
}
