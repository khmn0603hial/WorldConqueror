import { peaceProvinceIds } from './peace-regions.ts';
import type { ConstructionState, ConstructionContext, ProvinceProfile } from '../types/construction';
import type { Army } from '../types/army';
import { TRADE_PRICE } from '../data/resources.ts';
import { subjectTrade } from '../data/subjects.ts';
import { removeAnnexedForces } from './annexed-forces.ts';
import { controller } from './army.ts';
import { joinWars } from './subject-wars.ts';
import { restorePolishFront } from './europe-war.ts';
import { getGreatCircleDistanceKm } from '../utils/mapWrap.ts';
import { puppetTerritories } from './peace-puppets.ts';

export function finishPeace(
  s: ConstructionState,
  c: ConstructionContext,
  loser: string,
  demands: string[],
  player: string | null = null,
) {
  const agreement = s.army?.peace?.find((p) => p.loser === loser);
  if (!agreement) return s;
  const members = [loser, ...(agreement.subjects ?? [])];
  let army = structuredClone(s.army!);
  army.annexed ??= {};
  const winners = agreement.conference?.order ?? [agreement.winner];
  for (const [id, occupier] of Object.entries(army.control)) {
    if (members.includes(occupier)) releaseOccupation(army.control, army.annexed, id);
    else if (members.includes(army.annexed[id] ?? c.profiles.get(id)?.ownerId ?? ''))
      releaseOccupation(army.control, army.annexed, id);
  }
  for (const region of c.politicalStates ?? [])
    if (
      demands.includes(region.id) &&
      region.id !== agreement.puppetSeat &&
      !agreement.conference?.puppetClaims?.[region.id]
    )
      for (const id of peaceProvinceIds(s, region, members)) {
        army.control[id] = agreement.conference?.claims[region.id] ?? agreement.winner;
        army.annexed[id] = army.control[id];
      }
  const puppetResources = puppetTerritories(s, c, army, loser);
  const destinations = new Map<string, ProvinceProfile[]>();
  const relocated = new Map<string, string>();
  for (const unit of army.corps) {
    const holder = controller(army, c, unit.location) ?? '';
    if (holder === unit.nation || !members.includes(holder) || members.includes(unit.nation)) continue;
    const former = controller(s.army!, c, unit.location);
    if (unit.nation !== agreement.winner && former !== unit.nation && former !== agreement.winner)
      continue;
    if (!destinations.has(unit.nation)) {
      destinations.set(
        unit.nation,
        [...c.profiles.values()].filter((p) => controller(army, c, p.id) === unit.nation),
      );
    }
    const candidates = destinations.get(unit.nation)!;
    if (!candidates.length) continue;
    const key = unit.nation + ':' + unit.location;
    if (!relocated.has(key)) {
      const origin = c.profiles.get(unit.location);
      const distance = (p: ProvinceProfile) =>
        origin?.center && p.center
          ? getGreatCircleDistanceKm(origin.center, p.center)
          : origin?.neighborIds.includes(p.id)
            ? 0
            : Infinity;
      let nearest = candidates[0],
        best = distance(nearest);
      for (const candidate of candidates.slice(1)) {
        const value = distance(candidate);
        if (value < best) {
          nearest = candidate;
          best = value;
        }
      }
      relocated.set(key, nearest.id);
    }
    unit.location = relocated.get(key)!;
    delete unit.target;
    delete unit.march;
    delete unit.retreat;
  }
  army = restorePolishFront(s, c, army, members, winners);
  army.peace = army.peace!.filter((p) => p.loser !== loser);
  if (agreement.puppet) {
    army.subjects = { ...army.subjects, [loser]: agreement.puppet };
    army.defeated = army.defeated?.filter((id) => id !== loser);
    army.capitulated = army.capitulated?.filter((id) => id !== loser);
    for (const [leader, group] of Object.entries(army.factions ?? {})) {
      if (!group.includes(loser)) continue;
      if (leader === loser) delete army.factions![leader];
      else army.factions![leader] = group.filter((id) => id !== loser);
    }
    const resources = puppetResources && {
      ...puppetResources,
      deals: puppetResources.deals.map((d) => {
        const price = subjectTrade(d.importerId, d.exporterId, army) ? 0 : d.units / TRADE_PRICE.units;
        return {
          ...d,
          paidCivilianIC: price * TRADE_PRICE.civilianFactories,
          paidCurrencyPerDay: price * TRADE_PRICE.currencyPerDay,
        };
      }),
    };
    return joinWars(
      {
        ...s,
        army: removeAnnexedForces(
          army,
          c,
          members.filter((id) => id !== loser),
        ),
        resources,
      },
      player,
    );
  }
  const settled = { ...s, resources: puppetResources, army: removeAnnexedForces(army, c, members) };
  return puppetResources !== s.resources ? joinWars(settled, player) : settled;
}

function releaseOccupation(control: Army['control'], annexed: Army['annexed'], id: string) {
  const owner = annexed?.[id];
  if (owner) control[id] = owner;
  else delete control[id];
}

export function restoreSettledOccupations(s: ConstructionState, c: ConstructionContext) {
  const army = s.army;
  if (!army) return s;
  const pending = new Set((army.peace ?? []).flatMap((p) => [p.loser, ...(p.subjects ?? [])]));
  const settled = new Set((army.defeated ?? []).filter((id) => !pending.has(id)));
  if (!settled.size) return s;
  const control = { ...army.control };
  for (const [id, occupier] of Object.entries(control)) {
    if (!settled.has(occupier)) continue;
    const owner = army.annexed?.[id] ?? c.profiles.get(id)?.ownerId;
    if (owner && s.resources?.nations[occupier]?.atWarWith.includes(owner)) continue;
    releaseOccupation(control, army.annexed, id);
  }
  return { ...s, army: { ...army, control } };
}

export function occupiedDemands(
  s: ConstructionState,
  c: ConstructionContext,
  loser: string,
  winner: string,
) {
  const members = [loser, ...(s.army?.peace?.find((p) => p.loser === loser)?.subjects ?? [])];
  return (c.politicalStates ?? [])
    .filter((r) => peaceProvinceIds(s, r, members).some((id) => s.army?.control[id] === winner))
    .map((r) => r.id);
}
