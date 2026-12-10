import { repatriateDivisions } from './repatriation.ts';
import { liberatedController } from './liberation.ts';
import { unitSupply } from './supply.ts';
import { commanderSpecialties, groupCommander } from './german-generals.ts';
import { reduceDivisionEquipment } from './reinforcement.ts';
import { formationStats } from './formation-stats.ts';
import { advanceMarches, travelTicks, arrive, manualOrder } from './manual-movement.ts';
import { crossesRiver, defensePartner, retreatRoute } from './combat-geography.ts';
import {
  corpsTypes,
  supports,
  type Army,
  type Corps,
  type CorpsType,
  type Support,
} from '../types/army.ts';
import type { ConstructionState, ConstructionContext } from '../types/construction';
import { provinceState } from './construction/state.ts';

const combatAttrition = 0.4;

export const emptyArmy = (): Army => ({ corps: [], control: {}, mobilized: [], next: 1 });
export const controller = (a: Army, c: ConstructionContext, id: string) =>
  a.control[id] ?? a.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
export function muster(a: Army, nation: string, location: string, type: CorpsType, support: Support[]) {
  const id = a.next++;
  a.corps.push({
    id,
    nation,
    location,
    type,
    support,
    org: 100,
    strength: 100,
    commander: {
      attack: 2 + (id % 4),
      defense: 2 + ((id * 3) % 4),
      maneuver: type === 'motor' || type === 'mechanized' ? 7 : 4,
      logistics: 4 + (id % 3),
      loyalty: 80,
      faction: '정규군',
      traits: [type === 'armor' ? '기갑 지휘' : '야전 지휘'],
      victories: 0,
    },
  });
}
export function recruit(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  id: string,
  type: CorpsType,
  support: Support[],
) {
  const army = structuredClone(s.army ?? emptyArmy());
  if (
    !c.profiles.has(id) ||
    controller(army, c, id) !== n ||
    !corpsTypes.includes(type) ||
    support.length > 2 ||
    support.some((v) => !supports.includes(v)) ||
    new Set(support).size !== support.length
  )
    return s;
  muster(army, n, id, type, support);
  return { ...s, army };
}
export function order(
  s: ConstructionState,
  c: ConstructionContext,
  n: string,
  id: number,
  target: string,
) {
  if (!s.army) return s;
  const army = s.army;
  const unit = army.corps.find((u) => u.id === id && u.nation === n);
  if (
    !unit ||
    unit.target ||
    unit.org < 10 ||
    !c.profiles.get(unit.location)?.neighborIds.includes(target) ||
    !c.profiles.has(target) ||
    army.corps.some((u) => u.target === unit.location)
  )
    return s;
  if (controller(army, c, target) !== n && army.corps.some((u) => u.target === target && u.nation !== n))
    return s;
  return manualOrder(s, c, n, new Set([id]), target, false);
}
const base = {
  infantry: [12, 3, 19, 6, 0.1],
  armor: [18, 22, 13, 24, 0.8],
  motor: [14, 6, 14, 14, 0.25],
  mixed: [14, 8, 17, 12, 0.3],
  mechanized: [16, 13, 19, 18, 0.48],
  mountain: [11, 3, 18, 9, 0.08],
};
export function battlefield(s: ConstructionState, c: ConstructionContext, target: string) {
  const army = s.army!,
    profile = c.profiles.get(target)!,
    p = provinceState(s, c, target);
  const lat = profile.latitude ?? 0;
  const month = new Date(Date.UTC(1930, 0, 1) + s.tick * 21600000).getUTCMonth();
  const season = (month + (lat < 0 ? 6 : 0)) % 12;
  const environment = army.corps.some((u) => u.location === target && u.strength < 40)
    ? 'SCORCHED'
    : Math.abs(lat) > 35 && (season === 11 || season < 2)
      ? 'FROZEN'
      : Math.abs(lat) > 25 && season >= 2 && season <= 3
        ? 'MUD'
        : 'NORMAL';
  const capacity =
    (profile.urbanTier === 'METROPOLIS' ? 6 : profile.urbanTier === 'TOWN' ? 4 : 2) +
    p.infrastructure -
    (profile.mountain ? 1 : 0) +
    p.works.NAVAL_PORT +
    p.factorySlots.filter((x) => x.type === 'SUPPLY_DEPOT').length * 2;
  const attack = army.corps.filter((u) => u.target === target);
  const holder = controller(army, c, target);
  const defend = army.corps.filter((u) => u.location === target && defensePartner(s, holder, u.nation));
  function side(units: Corps[], attacking: boolean) {
    const excess = Math.max(
        0,
        units.reduce((sum, u) => sum + Math.max(1, (u.formation?.line.length ?? 1) / 6), 0) / capacity -
          1,
      ),
      density = Math.exp(-excess);
    let soft = 0,
      hard = 0,
      defense = 0,
      breakthrough = 0,
      hardness = 0,
      strength = 0,
      org = 0;
    for (const u of units) {
      const leader = groupCommander(army, u);
      const commander = leader ?? { attack: 1, defense: 1, maneuver: 1, logistics: 1 };
      const leadership = 1 + (leader?.level ?? 0) / 100;
      const specialty = commanderSpecialties(u, leader);
      const spec = u.formation && formationStats(u.formation);
      const [sa, ha, d, b, h] = spec
        ? [spec.soft, spec.hard, spec.defense, spec.breakthrough, spec.hardness]
        : base[u.type];
      const supply = Math.min(
        1,
        0.55 +
          p.infrastructure * 0.07 +
          commander.logistics * leadership * 0.025 +
          (u.support.includes('logistics') ? 0.12 : 0),
      );
      const weather = environment === 'NORMAL' ? 1 : u.type === 'mountain' ? 0.95 : 0.8;
      const logistics = unitSupply(s, c, u);
      const readiness = logistics <= 50 ? 0.5 * (0.35 + (0.65 * logistics) / 50) : logistics / 100;
      const factor =
        (density * supply * weather * u.strength * readiness * (u.personnel ?? 100)) / 10000;
      const crossing =
        attacking &&
        !u.support.includes('engineer') &&
        crossesRiver(c.profiles.get(u.location)?.center, profile.center, c.rivers);
      const terrain = attacking && profile.mountain && u.type !== 'mountain' ? 0.8 : 1;
      const fire = factor * (1 + commander.attack * leadership * 0.03) * terrain * (crossing ? 0.5 : 1);
      soft +=
        (sa * specialty.attack +
          (u.support.includes('artillery') ? 5 * density * specialty.artillery : 0)) *
        fire;
      hard += (ha * specialty.attack + (u.support.includes('flak') ? 2 : 0)) * fire;
      defense +=
        d *
        factor *
        (1 + commander.defense * leadership * 0.03) *
        specialty.defense *
        (attacking ? 1 : 1 + p.works.FORTIFICATIONS * 0.12);
      breakthrough +=
        b *
        factor *
        (1 + commander.maneuver * leadership * 0.03 + (u.support.includes('scout') ? 0.1 : 0));
      strength += u.strength;
      org += u.org;
      hardness += h;
    }
    return {
      units,
      soft,
      hard,
      defense,
      breakthrough,
      hardness: hardness / Math.max(1, units.length),
      strength,
      org,
      density,
      excess,
    };
  }
  const left = side(defend, false),
    right = side(attack, true);
  const damage = (soft: number, hard: number, h: number, block: number) => {
    const fire = soft * (1 - h) + hard * h;
    return 0.65 * (Math.min(fire, block) + 4 * Math.max(0, fire - block));
  };
  const hitLeft = damage(right.soft, right.hard, left.hardness, left.defense);
  const hitRight = damage(left.soft, left.hard, left.hardness, right.breakthrough);
  const powerA = hitLeft * right.org,
    powerD = hitRight * left.org;
  return {
    left,
    right,
    capacity,
    environment,
    hitLeft,
    hitRight,
    chance: Math.round((100 * powerA) / (powerA + powerD || 1)),
  };
}
export function resolveCombatTick(s: ConstructionState, c: ConstructionContext) {
  if (!s.army?.corps.length) return s;
  const army = structuredClone(s.army),
    next = { ...s, army };
  repatriateDivisions(next, c);
  advanceMarches(next, c);
  const targets = new Set(army.corps.flatMap((u) => (u.target ? [u.target] : [])));
  for (const u of army.corps)
    if (!u.target && u.org < 100 && !targets.has(u.location))
      u.org = Math.min(100, u.org + (2 * unitSupply(next, c, u)) / 100);
  for (const target of targets) {
    const b = battlefield(next, c, target);
    for (const [side, hit] of [
      [b.left, b.hitLeft],
      [b.right, b.hitRight],
    ] as const) {
      const opponents = side === b.left ? b.right.units : b.left.units;
      const polishShare =
        army.europe?.separatePolishWar && !army.europe.sovietCreditVoided
          ? opponents.filter((unit) => unit.nation === 'POL').length / (opponents.length || 1)
          : 0;
      for (const u of side.units) {
        const damage = hit / side.units.length;
        const lossesPerDivision = damage * 0.2;
        u.org = Math.max(0, Math.min(100 * side.density, u.org - damage * 0.8));
        const previousPersonnel = u.personnel ?? 100;
        u.personnel = Math.max(0, previousPersonnel - lossesPerDivision * combatAttrition);
        const manpower = u.formation ? formationStats(u.formation).men : 2000;
        const losses = (army.casualties ??= {});
        const lost = (manpower * (previousPersonnel - u.personnel)) / 100;
        losses[u.nation] = (losses[u.nation] ?? 0) + lost;
        if (u.nation === 'SOV' && polishShare && army.europe)
          army.europe.sovietPolishLosses = (army.europe.sovietPolishLosses ?? 0) + lost * polishShare;
        const oldStrength = u.strength;
        const equipmentLoss = lossesPerDivision * (unitSupply(next, c, u) <= 50 ? 2.5 : 1) + side.excess;
        u.strength = Math.max(0, u.strength - equipmentLoss * combatAttrition);
        reduceDivisionEquipment(u, oldStrength);
        if (u.personnel === 0 || (oldStrength > 0 && u.strength === 0)) {
          army.corps = army.corps.filter((x) => x !== u);
          continue;
        }
        if (u.org > 0) continue;
        delete u.march;
        if (side === b.left) {
          const route = retreatRoute(next, c, army, target, u.nation, targets);
          if (route) {
            u.retreat = { from: target, tick: s.tick };
            u.location = route;
          } else army.corps = army.corps.filter((x) => x !== u);
        }
        delete u.target;
      }
    }
    if (!army.corps.some((u) => u.location === target && b.left.units.includes(u))) {
      for (const u of army.corps.filter((u) => u.target === target)) {
        if (u.march && u.march.elapsed < travelTicks(c, u, u.location, target)) continue;
        army.control[target] = liberatedController(next, c, target, u.nation);
        arrive(u, target);
        u.commander.victories++;
        if (u.commander.victories % 3 === 0) u.commander.attack = Math.min(10, u.commander.attack + 1);
      }
    }
  }
  return next;
}
