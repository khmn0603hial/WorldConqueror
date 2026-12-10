import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { Model } from './equipment-ledger';
import { equipmentLedger } from './equipment-ledger.ts';

export const colonialLaws = {
  lenient: { name: '자치 행정', equipment: 1, change: 0.6 },
  balanced: { name: '군정', equipment: 3, change: 0.15 },
  strict: { name: '강압 통치', equipment: 6, change: -0.5 },
} as const;
export type ColonialLaw = keyof typeof colonialLaws;
export const initialResistance = 20;

export function occupationEfficiency(
  s: ConstructionState,
  id: string,
  owner: string,
  stateId?: string,
  cores?: readonly string[],
) {
  const army = s.army;
  if (
    (!army?.control[id] && !army?.annexed?.[id]) ||
    cores?.includes(owner) ||
    army?.focusCores?.[id] === owner
  )
    return 1;
  const resistance = army?.occupation?.[owner + ':' + stateId]?.resistance ?? initialResistance;
  return 1 - Math.min(100, Math.max(0, resistance)) / 100;
}

export function colonies(s: ConstructionState, c: ConstructionContext) {
  const army = s.army;
  if (!army || (!Object.keys(army.control).length && !Object.keys(army.annexed ?? {}).length)) return [];
  return (c.politicalStates ?? []).flatMap((region) => {
    const counts = new Map<string, number>();
    for (const id of region.provinceIds) {
      const owner = army.control[id] ?? army.annexed?.[id];
      if (!owner || region.coreCountryIds.includes(owner) || army.focusCores?.[id] === owner) continue;
      counts.set(owner, (counts.get(owner) ?? 0) + 1);
    }
    return [...counts].map(([owner, count]) => ({ key: owner + ':' + region.id, region, owner, count }));
  });
}
export function setColonialLaw(s: ConstructionState, nation: string, law: string) {
  if (!s.army || !Object.hasOwn(colonialLaws, law)) return s;
  return {
    ...s,
    army: { ...s.army, colonialLaws: { ...s.army.colonialLaws, [nation]: law as ColonialLaw } },
  };
}
export function occupationTick(s: ConstructionState, c: ConstructionContext) {
  if (s.tick % 4 || !s.army) return s;
  const held = colonies(s, c);
  if (!held.length && !Object.keys(s.army.occupation ?? {}).length) return s;
  const occupation: NonNullable<typeof s.army.occupation> = {};
  let production = s.production;
  for (const { key, owner, count } of held) {
    const law = colonialLaws[s.army.colonialLaws?.[owner] ?? 'balanced'] ?? colonialLaws.balanced;
    const required = law.equipment * Math.ceil(count / 5);
    let supplied = 0;
    if (production) {
      const ledger = equipmentLedger(production, owner);
      for (let level = 1; level <= 10 && supplied < required; level++) {
        const model: Model = `INFANTRY_EQ:${level}`;
        const used = Math.min(required - supplied, Math.floor(ledger.available(model)));
        if (used && ledger.take(model, used)) supplied += used;
      }
      if (supplied) production = ledger.result();
    }
    const change = law.change + (1 - supplied / required) * 0.9;
    occupation[key] = {
      supplied,
      resistance: Math.min(
        100,
        Math.max(0, (s.army.occupation?.[key]?.resistance ?? initialResistance) + change),
      ),
    };
  }
  return { ...s, production, army: { ...s.army, occupation } };
}
