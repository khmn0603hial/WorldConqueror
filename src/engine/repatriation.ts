import { controller } from './army.ts';
import { relation } from './movement-geography.ts';
import { getGreatCircleDistanceKm } from '../utils/mapWrap.ts';
import type { ConstructionContext, ConstructionState, ProvinceProfile } from '../types/construction';

export function repatriateDivisions(s: ConstructionState, c: ConstructionContext) {
  const army = s.army!;
  const homes = new Map<string, ProvinceProfile[]>();
  const destinations = new Map<string, string>();
  for (const unit of army.corps) {
    if (unit.target && relation(s, c, unit.nation, unit.target) !== 'enemy') delete unit.target;
    if (relation(s, c, unit.nation, unit.location) !== 'neutral') continue;
    const key = unit.nation + ':' + unit.location;
    let home = destinations.get(key);
    if (!home) {
      let owned = homes.get(unit.nation);
      if (!owned) {
        const controlled = [...c.profiles.values()].filter(
          (p) => controller(army, c, p.id) === unit.nation,
        );
        const cores = controlled.filter(
          (p) =>
            army.focusCores?.[p.id] === unit.nation ||
            p.coreCountryIds?.includes(unit.nation) ||
            (p.ownerId === unit.nation && p.homeland),
        );
        owned = cores.length ? cores : controlled;
        homes.set(unit.nation, owned);
      }
      const origin = c.profiles.get(unit.location)?.center;
      let shortest = Infinity;
      for (const p of owned) {
        const distance = origin && p.center ? getGreatCircleDistanceKm(origin, p.center) : Infinity;
        if (!home || distance < shortest) {
          home = p.id;
          shortest = distance;
        }
      }
      if (home) destinations.set(key, home);
    }
    if (!home) continue;
    unit.location = home;
    delete unit.march;
    delete unit.target;
    delete unit.retreat;
    delete unit.planOrder;
  }
}
