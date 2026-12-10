import { reinforcementRate } from './supply.ts';
import type { ConstructionContext } from '../types/construction';
import type { Corps } from '../types/army';
import type { ConstructionState } from '../types/construction';
import type { EquipmentType, ProductionState } from '../types/production';
import { basicFormation, equipmentNeeds } from './recruitment.ts';

export const divisionNeeds = (u: Corps) =>
  equipmentNeeds(u.formation ?? { ...basicFormation(), support: u.support });
export function equipmentOnHand(u: Corps) {
  return Object.fromEntries(
    [...divisionNeeds(u)].map(([key, need]) => [
      key,
      Math.max(0, Math.min(need, u.equipment?.[key] ?? Math.floor((need * u.strength) / 100))),
    ]),
  ) as NonNullable<Corps['equipment']>;
}
export function deployedEquipment(state: ConstructionState, nation: string) {
  const totals = new Map<string, number>();
  for (const division of state.army?.corps ?? []) {
    if (division.nation !== nation) continue;
    for (const [model, count] of Object.entries(equipmentOnHand(division))) {
      if (count) totals.set(model, (totals.get(model) ?? 0) + count);
    }
  }
  return totals;
}
export function reduceDivisionEquipment(u: Corps, oldStrength: number) {
  if (!u.equipment || oldStrength <= 0) return;
  const ratio = u.strength / oldStrength;
  for (const key of Object.keys(u.equipment) as (keyof typeof u.equipment)[])
    u.equipment[key] = (u.equipment[key] ?? 0) * ratio;
}
export function reinforceDivisions(s: ConstructionState, c?: ConstructionContext) {
  const army = s.army,
    production = s.production;
  if (!army || !production) return s;
  const byNation = new Map<
    string,
    {
      totals: ProductionState['equipmentStockpile'][string];
      models: NonNullable<ProductionState['variantStockpile']>[string];
    }
  >();
  const changed = new Map<number, Corps>();
  for (const u of army.corps) {
    if (u.strength >= 100 || !production.equipmentStockpile[u.nation]) continue;
    let stock = byNation.get(u.nation);
    if (!stock) {
      stock = {
        totals: { ...production.equipmentStockpile[u.nation] },
        models: { ...production.variantStockpile?.[u.nation] },
      };
      byNation.set(u.nation, stock);
    }
    const delivery = c ? reinforcementRate(s, c, u) : 1;
    if (!delivery) continue;
    const equipment = equipmentOnHand(u);
    let delivered = false,
      wanted = 0,
      held = 0;
    for (const [key, need] of divisionNeeds(u)) {
      const [type, level] = key.split(':') as [EquipmentType, string];
      const vehicle = stock.models[key] ?? 0,
        total = stock.totals[type] ?? 0;
      const tracked = Object.entries(stock.models).reduce(
        (sum, [k, v]) => sum + (k.startsWith(type + ':') ? (v ?? 0) : 0),
        0,
      );
      const legacy = level === '1' ? Math.max(0, total - tracked) : 0;
      const take = Math.max(
        0,
        Math.min(
          Math.ceil(need - equipment[key]!),
          Math.ceil((need - equipment[key]!) * delivery),
          total,
          vehicle + legacy,
        ),
      );
      if (take) {
        delivered = true;
        stock.totals[type] = total - take;
        stock.models[key] = Math.max(0, vehicle - take);
        equipment[key] = Math.min(need, equipment[key]! + take);
      }
      wanted += need;
      held += equipment[key]!;
    }
    if (delivered) changed.set(u.id, { ...u, equipment, strength: (100 * held) / wanted });
  }
  if (!changed.size) return s;
  const totals = { ...production.equipmentStockpile },
    variants = { ...production.variantStockpile };
  for (const [id, stock] of byNation) {
    totals[id] = stock.totals;
    variants[id] = stock.models;
  }
  return {
    ...s,
    army: { ...army, corps: army.corps.map((u) => changed.get(u.id) ?? u) },
    production: { ...production, equipmentStockpile: totals, variantStockpile: variants },
  };
}
