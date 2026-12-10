import type { ConstructionContext, ConstructionState } from '../types/construction';
import { equipmentLedger, type Model } from './equipment-ledger.ts';
import { basicFormation, equipmentNeeds } from './recruitment.ts';
import { formationStats, formationType } from './formation-stats.ts';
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
  const template = army?.formations?.[nation]?.find((entry) => entry.id === formationId);
  const country = s.resources?.nations[nation];
  if (!army || !template || !country) return { state: s, reason: '사용할 편제를 선택하세요.' };
  const form = { ...template, type: formationType(template.type, template.line) };
  const units = army.corps.filter((unit) => unit.nation === nation && ids.has(unit.id));
  const targets = units.filter((unit) => JSON.stringify(unit.formation) !== JSON.stringify(form));
  if (!targets.length) return { state: s, reason: '이미 이 편제를 사용하고 있습니다.' };
  const oldMen = targets.reduce((sum, unit) => {
    if (!unit.manpowerReserved) return sum;
    const old = unit.formation ?? { ...basicFormation(), support: unit.support };
    return sum + Math.round((formationStats(old).men * (unit.personnel ?? 100)) / 100);
  }, 0);
  const personnel = manpowerBalance(s, c, nation);
  const menPerDivision = formationStats(form).men;
  const minimum = Math.ceil(menPerDivision / 100) * targets.length;
  const usableMen = oldMen + personnel.available;
  if (usableMen < minimum)
    return {
      state: s,
      reason: `편제 변경에 필요한 최소 인력(1%)이 부족합니다. 필요 ${minimum.toLocaleString('ko-KR')}명 · 가용 ${usableMen.toLocaleString('ko-KR')}명`,
    };
  const assignedMen = Math.min(usableMen, menPerDivision * targets.length);
  const share = (total: number, i: number) =>
    Math.floor(total / targets.length) + Number(i < total % targets.length);
  const stock = equipmentLedger(
    s.production ?? { nextId: 1, lines: [], equipmentStockpile: {} },
    nation,
  );
  for (const unit of targets)
    for (const [key, count] of Object.entries(equipmentOnHand(unit)))
      stock.add(key as Model, Math.floor(count ?? 0));
  const requirements = equipmentNeeds(form);
  const available = [...requirements].map(([key, count]) => {
    const total = Math.min(count * targets.length, Math.floor(stock.available(key)));
    stock.take(key, total);
    return [key, total] as const;
  });
  const required = [...requirements.values()].reduce((sum, count) => sum + count, 0);
  const changed = new Map(targets.map((unit, i) => [unit.id, i]));
  const modelKey = JSON.stringify([form.type, form.line, form.support]);
  return {
    state: {
      ...s,
      army: {
        ...army,
        corps: army.corps.map((unit) => {
          const i = changed.get(unit.id);
          if (i === undefined) return unit;
          const equipment = Object.fromEntries(available.map(([key, total]) => [key, share(total, i)]));
          const held = Object.values(equipment).reduce((sum, count) => sum + count, 0);
          return {
            ...unit,
            formation: structuredClone(form),
            modelKey,
            type: form.type,
            support: [...form.support],
            equipment,
            strength: required ? (100 * held) / required : 100,
            personnel: menPerDivision ? (100 * share(assignedMen, i)) / menPerDivision : 100,
            manpowerReserved: true,
          };
        }),
      },
      production: stock.result(),
      resources: {
        ...s.resources!,
        nations: {
          ...s.resources!.nations,
          [nation]: {
            ...country,
            militaryManpower: Math.max(0, personnel.inService - oldMen + assignedMen),
          },
        },
      },
    },
  };
}
