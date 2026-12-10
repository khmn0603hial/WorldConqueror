import { resolveGovernmentEvent } from './politics.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import { enterWar } from './subject-wars.ts';
import { controller, muster } from './army.ts';
import { registerStartingFormations } from './recruitment.ts';
import { breakGermanSovietPact, endWars, signPartitionPact } from './partition-pacts.ts';
import { establishExile, europeNews, frenchSettlement, offerExile } from './europe-governments.ts';

export function prepare1939Diplomacy(s: ConstructionState) {
  if (!s.army || s.army.europe?.historicalStart || s.germanFocus?.branch !== 0) return s;
  const signed = signPartitionPact(s);
  if (!signed.army?.europe) return s;
  return {
    ...signed,
    germanFocus: signed.germanFocus && {
      ...signed.germanFocus,
      completed: [...new Set([...signed.germanFocus.completed, 'pact'])],
      appeals: signed.germanFocus.appeals.filter((a) => a.focus !== 'pact'),
    },
    army: { ...signed.army, europe: { ...signed.army.europe, historicalStart: true as const } },
  };
}

const startBarbarossa = (Date.UTC(1941, 5, 22) - Date.UTC(1930, 0, 1)) / 21600000;

export function europeWarTick(s: ConstructionState, c: ConstructionContext, player: string | null) {
  if (!s.army?.europe && s.germanFocus?.pact) s = signPartitionPact(s);
  const e = s.army?.europe;
  if (!e || !s.army || !s.resources) return s;
  let next = s;
  const war = s.resources.nations.GER?.atWarWith.includes('POL');
  if (war && e.germanInvasion === undefined && !e.partitioned) {
    const factions = { ...s.army.factions };
    if (factions.GBR && !Object.values(factions).some((members) => members.includes('POL')))
      factions.GBR = [...factions.GBR, 'POL'];
    next = { ...s, army: { ...s.army, factions, europe: { ...e, germanInvasion: s.tick } } };
  }
  const invasion = next.army!.europe!.germanInvasion;
  if (
    war &&
    s.germanFocus?.pact &&
    !e.partitioned &&
    !e.sovietCreditVoided &&
    !s.army.defeated?.includes('SOV') &&
    invasion !== undefined &&
    (s.tick >= invasion + 64 || s.army.capitulated?.includes('POL'))
  )
    next = enterWar(next, 'SOV', 'POL');
  if (s.tick >= startBarbarossa && s.germanFocus?.pact) next = breakGermanSovietPact(next);
  const french = next.politics?.GER?.events?.history.find(
    (event) => event.kind === 'french_settlement' && !event.status,
  );
  if (
    next.army?.europe?.frenchSettlement === 'pending' &&
    french &&
    (player !== 'GER' || french.expires <= s.tick)
  ) {
    const roll = (Math.imul(s.tick ^ 0x5ac1521, 2654435761) >>> 0) / 0x100000000;
    next = resolveGovernmentEvent(
      next,
      'GER',
      french.id,
      player === 'GER' || roll < 0.6 ? 'yes' : 'no',
      c,
    );
  }
  return processExileRequests(next, c, player);
}

export function processExileRequests(
  s: ConstructionState,
  c: ConstructionContext,
  player: string | null,
) {
  let next = s;
  for (const event of next.politics?.GBR?.events?.history ?? []) {
    if (event.kind !== 'exile_request' || event.status || (player === 'GBR' && event.expires > s.tick))
      continue;
    const accepted =
      player === 'GBR' || (Math.imul(event.created ^ event.id, 2654435761) >>> 0) % 100 < 99;
    next = resolveGovernmentEvent(next, 'GBR', event.id, accepted ? 'yes' : 'no', c);
  }
  return next;
}

export function polishCanBePartitioned(s: ConstructionState) {
  const e = s.army?.europe;
  const opponents = s.resources?.nations.POL?.atWarWith ?? [];
  return (
    e && !e.partitioned && s.germanFocus?.pact && opponents.includes('GER') && opponents.includes('SOV')
  );
}

export function partitionPoland(s: ConstructionState, c: ConstructionContext) {
  const army = structuredClone(s.army!);
  army.europe!.partitioned = true;
  army.annexed ??= {};
  army.europe!.sovietPolishSites = Object.entries(army.control).filter(
    ([id, holder]) => holder === 'SOV' && c.profiles.get(id)?.ownerId === 'POL',
  ).length;
  const line = (latitude: number) =>
    latitude <= 50 ? 22.45 : latitude <= 52.4 ? 23.38 : latitude <= 53.35 ? 22.2 : 21.64;
  for (const p of c.profiles.values()) {
    if (p.ownerId !== 'POL' || (army.annexed[p.id] ?? 'POL') !== 'POL') continue;
    const x = p.center?.[0] ?? 21,
      y = p.center?.[1] ?? 52;
    army.annexed[p.id] = army.control[p.id] = x >= line(y) ? 'SOV' : 'GER';
  }
  army.defeated = [...new Set([...(army.defeated ?? []), 'POL'])];
  army.capitulated = [...new Set([...(army.capitulated ?? []), 'POL'])];
  army.corps = army.corps.filter((u) => u.nation !== 'POL');
  for (const unit of army.corps) {
    if (unit.target && c.profiles.get(unit.target)?.ownerId === 'POL') {
      delete unit.target;
      delete unit.march;
    }
  }
  const axis = army.factions?.GER ?? ['GER', 'ITA'];
  const next = endWars({ ...s, army }, 'POL', [...axis, 'SOV']);
  return offerExile(europeNews(next, 'POL', 'poland_partitioned', 'POL'), 'POL');
}

export function prepareFrenchDecision(s: ConstructionState) {
  const army = structuredClone(s.army!);
  army.europe = { ...army.europe, neutral: army.europe?.neutral ?? [], frenchSettlement: 'pending' };
  army.capitulated = [...new Set([...(army.capitulated ?? []), 'FRA'])];
  army.corps = army.corps.filter((u) => u.nation !== 'FRA');
  return europeNews({ ...s, army }, 'GER', 'french_settlement', 'FRA');
}

export function restorePolishFront(
  s: ConstructionState,
  c: ConstructionContext,
  army: NonNullable<ConstructionState['army']>,
  members: string[],
  winners: string[],
) {
  if (
    !members.includes('GER') ||
    !winners.includes('SOV') ||
    !army.europe?.separatePolishWar ||
    army.europe.partitioned ||
    !s.resources?.nations.POL?.atWarWith.includes('SOV')
  )
    return army;
  army.capitulated = army.capitulated?.filter((id) => id !== 'POL');
  army.defeated = army.defeated?.filter((id) => id !== 'POL');
  for (const p of c.profiles.values()) {
    if (p.ownerId !== 'POL' || army.annexed?.[p.id]) continue;
    if (['SOV', ...members].includes(army.control[p.id])) delete army.control[p.id];
  }
  const positions = new Set<string>();
  for (const u of army.corps) {
    if (u.nation !== 'SOV' || controller(army, c, u.location) !== 'POL') continue;
    u.target = u.location;
    delete u.march;
    positions.add(u.location);
  }
  for (const id of positions)
    if (!army.corps.some((u) => u.nation === 'POL' && u.location === id))
      muster(army, 'POL', id, 'infantry', []);
  return registerStartingFormations(army);
}
