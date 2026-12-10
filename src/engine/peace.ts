import { TRADE_PRICE } from '../data/resources.ts';
import { removeAnnexedForces } from './annexed-forces.ts';
import { subjectTrade } from '../data/subjects.ts';
import { joinWars } from './subject-wars.ts';
import { subjectRelations, subjectParent } from '../data/subjects.ts';
import { factionLeader } from './factions.ts';
import { automateConference, createConference } from './conference.ts';
import type { ConstructionState, ConstructionContext, ProvinceProfile } from '../types/construction';
import type { Army } from '../types/army';
import { controller } from './army.ts';
import { getGreatCircleDistanceKm } from '../utils/mapWrap.ts';
type SurrenderCities = { cities: ProvinceProfile[]; weights: Map<string, number> };
const cityProfiles = new WeakMap<ConstructionContext, Map<string, SurrenderCities>>();
export function cityLoss(s: ConstructionState, c: ConstructionContext, n: string) {
  let all = cityProfiles.get(c);
  if (!all) {
    all = new Map();
    for (const p of c.profiles.values()) {
      if (!p.homeland || (p.victoryPoints !== 5 && !p.surrenderPopulation)) continue;
      const record: SurrenderCities = all.get(p.ownerId) ?? { cities: [], weights: new Map() };
      record.cities.push(p);
      all.set(p.ownerId, record);
    }
    for (const [nation, { cities, weights }] of all) {
      const capital = cities.find((p) => p.victoryPoints === 5);
      const others = cities.filter((p) => p !== capital);
      const population = others.reduce((sum, p) => sum + (p.surrenderPopulation ?? 1), 0);
      const capitalShare = nation === 'FRA' ? 70 : 30;
      if (capital) weights.set(capital.id, others.length ? capitalShare : 100);
      for (const p of others)
        weights.set(
          p.id,
          ((capital ? 100 - capitalShare : 100) * (p.surrenderPopulation ?? 1)) / population,
        );
    }
    cityProfiles.set(c, all);
  }
  const { cities, weights } = all.get(n) ?? { cities: [], weights: new Map<string, number>() };
  const lost = cities.filter((p) =>
    s.resources?.nations[n]?.atWarWith.includes(s.army?.control[p.id] ?? ''),
  );
  const weight = lost.reduce((sum, p) => sum + (weights.get(p.id) ?? 0), 0);
  const percent =
    lost.length && lost.length === cities.length
      ? 100
      : weight > 0
        ? Math.max(0.01, Math.min(99.99, Math.floor(weight * 100 + 1e-8) / 100))
        : 0;
  return { cities, lost, percent, weights };
}
export function peaceTick(s: ConstructionState, c: ConstructionContext, player: string | null) {
  if (!s.resources || !s.army || !Object.keys(s.army.control).length) return s;
  let next = s;
  for (const [loser, r] of Object.entries(s.resources.nations)) {
    if (!r.atWarWith.length || s.army.peace?.some((p) => p.loser === loser)) continue;
    if (next.army?.defeated?.includes(loser) || next.army?.capitulated?.includes(loser)) continue;
    const parent = subjectParent(loser, next.army);
    if (parent && next.resources!.nations[parent] && !next.army?.defeated?.includes(parent)) continue;
    const { lost, percent, weights } = cityLoss(next, c, loser);
    if (percent !== 100) continue;
    const decisive = lost.reduce((a, b) =>
      (weights.get(b.id) ?? 0) > (weights.get(a.id) ?? 0) ? b : a,
    );
    const winner = next.army!.control[decisive.id];
    if (!winner) continue;
    const army = structuredClone(next.army!),
      nations = { ...next.resources!.nations };
    const leader = factionLeader(next, loser);
    const allies = leader
      ? army.factions![leader].filter(
          (id) => id !== loser && nations[id]?.atWarWith.some((enemy) => r.atWarWith.includes(enemy)),
        )
      : [];
    const remaining = allies.filter(
      (id) => !army.capitulated?.includes(id) && !army.defeated?.includes(id),
    );
    if (remaining.length) {
      (army.capitulated ??= []).push(loser);
      army.corps = army.corps.filter((u) => u.nation !== loser);
      if (leader === loser) {
        const majors = new Set(['USA', 'GBR', 'FRA', 'GER', 'SOV', 'JPN']);
        remaining.sort(
          (a, b) =>
            Number(majors.has(b)) - Number(majors.has(a)) ||
            (nations[b].militaryManpower ?? 0) - (nations[a].militaryManpower ?? 0),
        );
        army.factions![remaining[0]] = army.factions![loser];
        delete army.factions![loser];
      }
      next = { ...next, army };
      continue;
    }
    const subjects = Object.entries(subjectRelations(army))
      .filter(
        ([child, parent]) =>
          parent === loser && nations[child]?.atWarWith.some((id) => r.atWarWith.includes(id)),
      )
      .map(([child]) => child);
    subjects.push(...allies.filter((id) => !subjects.includes(id)));
    const defeated = [loser, ...subjects];
    for (const [id, nation] of Object.entries(nations)) {
      if (defeated.includes(id)) {
        nations[id] = { ...nation, atWarWith: [] };
      } else if (nation.atWarWith.some((enemy) => defeated.includes(enemy))) {
        nations[id] = {
          ...nation,
          atWarWith: nation.atWarWith.filter((enemy) => !defeated.includes(enemy)),
        };
      }
    }
    for (const g of army.groups ?? []) {
      if (g.plan && (defeated.includes(g.nation) || defeated.includes(g.plan.opponent))) delete g.plan;
    }
    for (const u of army.corps) {
      if (
        defeated.includes(u.nation) ||
        [u.target, ...(u.march?.path ?? [])].some(
          (id) => id && defeated.includes(controller(army, c, id) ?? ''),
        )
      ) {
        delete u.target;
        delete u.march;
      }
    }
    army.corps = army.corps.filter((u) => !defeated.includes(u.nation));
    next = { ...next, army, resources: { ...next.resources!, nations } };
    (army.defeated ??= []).push(...defeated);
    const winners = [...new Set([winner, ...r.atWarWith])].filter(
      (id) => !defeated.includes(id) && !army.defeated?.includes(id),
    );
    const conference =
      winners.length > 1
        ? automateConference(createConference(next, c, winners, defeated), next, c, defeated, player)
        : undefined;
    (army.peace ??= []).push({ winner, loser, subjects, conference });
    if (!winners.includes(player ?? '') && !defeated.includes(player ?? ''))
      next = finishPeace(
        next,
        c,
        loser,
        conference ? Object.keys(conference.claims) : occupiedDemands(next, c, loser, winner),
      );
  }
  return next;
}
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
  const army = structuredClone(s.army!);
  army.annexed ??= {};
  for (const [id, occupier] of Object.entries(army.control)) {
    if (members.includes(occupier)) releaseOccupation(army.control, army.annexed, id);
    else if (members.includes(c.profiles.get(id)?.ownerId ?? '') && !army.annexed[id])
      delete army.control[id];
  }
  for (const region of c.politicalStates ?? [])
    if (
      members.includes(region.ownerId) &&
      demands.includes(region.id) &&
      region.id !== agreement.puppetSeat
    )
      for (const id of region.provinceIds) {
        army.control[id] = agreement.conference?.claims[region.id] ?? agreement.winner;
        army.annexed[id] = army.control[id];
      }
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
    const resources = s.resources && {
      ...s.resources,
      deals: s.resources.deals.map((d) => {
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
  return { ...s, army: removeAnnexedForces(army, c, members) };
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
    .filter(
      (r) => members.includes(r.ownerId) && r.provinceIds.some((id) => s.army?.control[id] === winner),
    )
    .map((r) => r.id);
}
export function peaceInvolves(s: ConstructionState, nation: string) {
  return !!s.army?.peace?.some(
    (p) =>
      p.winner === nation ||
      p.loser === nation ||
      p.subjects?.includes(nation) ||
      p.conference?.order.includes(nation),
  );
}
