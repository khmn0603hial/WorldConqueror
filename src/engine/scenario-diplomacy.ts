import type { ConstructionState } from '../types/construction';
import { factionLeader, manageFaction } from './factions.ts';
import { setIndependenceGuarantee } from './guarantees.ts';

const alliedGuarantees = ['POL', 'BEL', 'HOL', 'ROM', 'CZE', 'DEN'];
const franceJoins = (Date.UTC(1937, 0, 1) - Date.UTC(1930, 0, 1)) / 21_600_000;

export function scenarioDiplomacy(s: ConstructionState): ConstructionState {
  if (!s.army || s.army.scenarioDiplomacy === 2) return s;
  let next = s;
  if (!s.army.scenarioDiplomacy) {
    for (const leader of ['GBR', 'SOV']) {
      if (!next.army?.defeated?.includes(leader)) next = manageFaction(next, leader, 'create');
    }
    for (const guarantor of ['GBR', 'FRA'])
      for (const target of alliedGuarantees)
        next = setIndependenceGuarantee(next, guarantor, target, true);
    next = { ...next, army: { ...next.army!, scenarioDiplomacy: 1 } };
  }
  if (next.tick < franceJoins) return next;
  if (factionLeader(next, 'GBR') === 'GBR' && !next.army!.defeated?.includes('FRA'))
    next = manageFaction(next, 'GBR', 'invite', 'FRA', true);
  return { ...next, army: { ...next.army!, scenarioDiplomacy: 2 } };
}

export function formAxis(s: ConstructionState) {
  let next = s;
  for (const id of ['GER', 'ITA']) {
    const leader = factionLeader(next, id);
    if (leader && leader !== 'GER') next = manageFaction(next, id, leader === id ? 'dissolve' : 'leave');
  }
  next = manageFaction(next, 'GER', 'create');
  return next.army?.defeated?.includes('ITA') ? next : manageFaction(next, 'GER', 'invite', 'ITA', true);
}
