import type { ConstructionContext, ConstructionState } from '../types/construction';
import { equipmentLedger, type Model } from './equipment-ledger.ts';
import { basicFormation, equipmentNeeds } from './recruitment.ts';
import { formationStats } from './formation-stats.ts';
import { manpowerBalance } from './manpower.ts';
import { equipmentOnHand } from './reinforcement.ts';

export function changeDivisionFormation(
  s: ConstructionState,
  c: ConstructionContext,
  nation: string,
  ids: ReadonlySet<number>,
  formationId: number,
) {
  const army = s.army;
  const form = army?.formations?.[nation]?.find((entry) => entry.id === formationId);
  const country = s.resources?.nations[nation];
  if (!army || !form || !country) return { state: s, reason: '사용할 편제를 선택하세요.' };
  const units = army.corps.filter((unit) => unit.nation === nation && ids.has(unit.id));
  const targets = units.filter((unit) => JSON.stringify(unit.formation) !== JSON.stringify(form));
  if (!targets.length) return { state: s, reason: '이미 이 편제를 사용하고 있습니다.' };
  const oldMen = targets.reduce((sum, unit) => {
    if (!unit.manpowerReserved) return sum;
    const old = unit.formation ?? { ...basicFormation(), support: unit.support };
    return sum + Math.round((formationStats(old).men * (unit.personnel ?? 100)) / 100);
  }, 0);
  const personnel = manpowerBalance(s, c, nation);
  const delta = targets.length * formationStats(form).men - oldMen;
  if (delta > personnel.available) return { state: s, reason: '징집 인력이 부족합니다.' };
  const stock = equipmentLedger(
    s.production ?? { nextId: 1, lines: [], equipmentStockpile: {} },
    nation,
  );
  for (const unit of targets)
    for (const [key, count] of Object.entries(equipmentOnHand(unit)))
      stock.add(key as Model, Math.floor(count ?? 0));
  const requirements = equipmentNeeds(form);
  for (const [key, count] of requirements)
    if (!stock.take(key, count * targets.length))
      return { state: s, reason: '편제에 필요한 장비가 부족합니다.' };
  const equipment = Object.fromEntries(requirements);
  const changed = new Set(targets.map((unit) => unit.id));
  const modelKey = JSON.stringify([form.type, form.line, form.support]);
  return {
    state: {
      ...s,
      army: {
        ...army,
        corps: army.corps.map((unit) =>
          changed.has(unit.id)
            ? {
                ...unit,
                formation: structuredClone(form),
                modelKey,
                type: form.type,
                support: [...form.support],
                equipment: { ...equipment },
                strength: 100,
                personnel: 100,
                manpowerReserved: true,
              }
            : unit,
        ),
      },
      production: stock.result(),
      resources: {
        ...s.resources!,
        nations: {
          ...s.resources!.nations,
          [nation]: { ...country, militaryManpower: Math.max(0, personnel.inService + delta) },
        },
      },
    },
  };
}
