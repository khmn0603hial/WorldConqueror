import { subjectRelations, subjectParent } from '../data/subjects.ts';
import { factionLeader } from './factions.ts';
import { automateConference, createConference } from './conference.ts';
import type { ConstructionState, ConstructionContext, ProvinceProfile } from '../types/construction';
import { controller } from './army.ts';
import {
  partitionPoland,
  polishCanBePartitioned,
  prepareFrenchDecision,
  processExileRequests,
} from './europe-war.ts';
import { finishPeace, occupiedDemands } from './peace-settlement.ts';

export { finishPeace, occupiedDemands, restoreSettledOccupations } from './peace-settlement.ts';
type SurrenderCities = { cities: ProvinceProfile[]; weights: Map<string, number> };
const cityProfiles = new WeakMap<ConstructionContext, Map<string, SurrenderCities>>();
function surrenderWeights(
  cities: ProvinceProfile[],
  capital: ProvinceProfile | undefined,
  share: number,
) {
  const weights = new Map<string, number>();
  const others = cities.filter((p) => p !== capital);
  const population = others.reduce((sum, p) => sum + (p.surrenderPopulation ?? 1), 0);
  if (capital) weights.set(capital.id, others.length ? share : 100);
  for (const p of others)
    weights.set(p.id, ((capital ? 100 - share : 100) * (p.surrenderPopulation ?? 1)) / population);
  return weights;
}
export function cityLoss(s: ConstructionState, c: ConstructionContext, n: string) {
  const puppet = s.army?.puppetCountries?.[n];
  let all = cityProfiles.get(c);
  if (!all) {
    all = new Map();
    for (const p of c.profiles.values()) {
      if (!p.homeland || (p.victoryPoints !== 5 && !p.surrenderPopulation)) continue;
      const record: SurrenderCities = all.get(p.ownerId) ?? { cities: [], weights: new Map() };
      record.cities.push(p);
      all.set(p.ownerId, record);
    }
    for (const [nation, record] of all) {
      const { cities } = record;
      const capital = cities.find((p) => p.victoryPoints === 5);
      record.weights = surrenderWeights(cities, capital, nation === 'FRA' ? 70 : 30);
    }
    cityProfiles.set(c, all);
  }
  let { cities, weights } = all.get(n) ?? { cities: [], weights: new Map<string, number>() };
  if (puppet) {
    const seat = c.profiles.get(s.army?.capitals?.[n] ?? puppet.seat);
    cities = [...c.profiles.values()].filter(
      (p) => (p === seat || p.surrenderPopulation) && s.army?.annexed?.[p.id] === n,
    );
    weights = surrenderWeights(cities, seat && cities.includes(seat) ? seat : undefined, 30);
  }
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
  for (const loser of Object.keys(s.resources.nations)) {
    const r = next.resources!.nations[loser];
    if (!r.atWarWith.length || s.army.peace?.some((p) => p.loser === loser)) continue;
    if (next.army?.defeated?.includes(loser)) continue;
    const alreadyCapitulated = next.army?.capitulated?.includes(loser);
    if (loser === 'POL' && alreadyCapitulated && polishCanBePartitioned(next)) {
      next = processExileRequests(partitionPoland(next, c), c, player);
      continue;
    }
    if (alreadyCapitulated) continue;
    const parent = subjectParent(loser, next.army);
    if (parent && next.resources!.nations[parent] && !next.army?.defeated?.includes(parent)) continue;
    const { lost, percent, weights } = cityLoss(next, c, loser);
    if (percent !== 100) continue;
    const decisive = lost.reduce((a, b) =>
      (weights.get(b.id) ?? 0) > (weights.get(a.id) ?? 0) ? b : a,
    );
    const winner = next.army!.control[decisive.id];
    if (!winner) continue;
    if (loser === 'POL' && polishCanBePartitioned(next)) {
      next = processExileRequests(partitionPoland(next, c), c, player);
      continue;
    }
    if (loser === 'FRA' && winner === 'GER' && !next.army?.europe?.frenchSettlement) {
      next = prepareFrenchDecision(next);
      continue;
    }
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
    const decisiveLeader = !!army.europe && (leader === 'GBR' || leader === 'GER' || leader === 'SOV');
    if ((remaining.length && !decisiveLeader) || (decisiveLeader && loser !== leader)) {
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
    if (defeated.includes('SOV') && army.europe) {
      army.europe.sovietCreditVoided = true;
      army.europe.sovietPolishLosses = 0;
      army.europe.sovietPolishSites = 0;
    }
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
    const sovietDelegate =
      loser === 'GBR' &&
      army.europe?.separatePolishWar &&
      !army.europe.sovietCreditVoided &&
      !subjectParent('SOV', army);
    const winners = [...new Set([winner, ...r.atWarWith, ...(sovietDelegate ? ['SOV'] : [])])].filter(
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
export function peaceInvolves(s: ConstructionState, nation: string) {
  return !!s.army?.peace?.some(
    (p) =>
      p.winner === nation ||
      p.loser === nation ||
      p.subjects?.includes(nation) ||
      p.conference?.order.includes(nation),
  );
}
